import json
import os
from unittest.mock import patch
from uuid import uuid4

import groq
import httpx
from django.db import connection
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.applications.models import Application, Conversation
from apps.candidates.models import CandidateProfile
from apps.jobs.models import Job
from portal.ai import agent, client, tools
from portal.http import Problem


class FictionalWorkspace(TransactionTestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            "fictional@example.test", role="Recruiter"
        )
        self.viewer = User.objects.create_user("viewer@example.test", role="Viewer")
        candidate = User.objects.create_user("candidate@example.test", role="Candidate")
        self.person = CandidateProfile.objects.create(
            user=candidate, full_name="Demo Person", email=candidate.email
        )
        self.job = Job.objects.create(
            created_by=self.staff,
            title="Fictional engineer",
            status="Open",
            experience_requirement="Entry level",
            department="Demo",
            location="Remote",
            employment_type="Contract",
        )
        self.app = Application.objects.create(
            profile=self.person,
            job=self.job,
            source="manual",
            submitted={"notice": 30, "name": "Demo Person", "email": candidate.email},
            recruiter_edits={"notice": 7},
            job_snapshot={},
        )
        self.api = APIClient()
        self.api.force_login(self.staff)

    def chat(self, prompt, **kw):
        return self.api.post(
            "/api/assistant/chat", dict(prompt=prompt, **kw), format="json"
        )


def call(name, args, identifier):
    return {
        "id": identifier,
        "type": "function",
        "function": {"name": name, "arguments": json.dumps(args)},
    }


class AssistantTests(FictionalWorkspace):
    def setUp(self):
        super().setUp()
        self.enterContext(
            patch.dict(
                os.environ,
                GROQ_API_KEY="offline",
                GROQ_MODEL="test-model",
                GROQ_MAX_TOOL_ROUNDS="2",
                GROQ_MAX_COMPLETION_TOKENS="512",
            )
        )
        self.requests = []
        self.responses = []
        self.transport = httpx.MockTransport(self.respond)
        sdk = groq.Groq

        def offline_client(**options):
            self.assertEqual(options["max_retries"], 0)
            self.assertEqual(options["base_url"], "https://api.groq.com")
            options["max_retries"] = 0
            return sdk(**options, http_client=httpx.Client(transport=self.transport))

        self.enterContext(patch.object(groq, "Groq", side_effect=offline_client))

    def test_turn_deadline_stops_before_another_provider_call(self):
        with patch("portal.ai.agent.monotonic", side_effect=[0, 241]):
            response = self.chat("Find candidates")
        self.assertEqual(response.status_code, 504)
        self.assertEqual(self.requests, [])

    def respond(self, request):
        self.assertFalse(connection.in_atomic_block)
        self.requests.append(json.loads(request.content))
        reply = self.responses.pop(0)
        if isinstance(reply, Exception):
            raise reply
        if isinstance(reply, int):
            return httpx.Response(
                reply, json={"error": {"message": "private provider detail"}}
            )
        calls = isinstance(reply, list)
        message = (
            {"role": "assistant", "tool_calls": reply}
            if calls
            else {"role": "assistant", "content": reply}
        )
        return httpx.Response(
            200,
            json={
                "id": "test",
                "model": "test-model",
                "created": 1,
                "object": "chat.completion",
                "choices": [
                    {
                        "index": 0,
                        "message": message,
                        "finish_reason": "tool_calls" if calls else "stop",
                    }
                ],
            },
        )

    def test_multiple_tools_and_grounded_citations(self):
        self.responses = [
            [call(tools.JOBS, {}, "jobs"), call(tools.NOTICE, {"max_days": 7}, "apps")],
            json.dumps(
                {"answer": "records", "ids": [str(self.job.pk), str(self.app.pk)]}
            ),
        ]
        response = self.chat("Who can join within a week and what jobs are open?")
        saved = Conversation.objects.get(pk=response.json()["id"])
        self.assertEqual(len(saved.messages), 2)
        reply = saved.messages[-1]
        self.assertEqual(len(reply["sources"]), 2)
        self.assertIn(str(self.app.pk), reply["sources"][1])
        self.assertIn("7 days", reply["text"])
        outbound = self.requests[-1]
        self.assertEqual(outbound["model"], "test-model")
        self.assertEqual(outbound["max_completion_tokens"], 512)
        self.assertEqual(
            [x["tool_call_id"] for x in outbound["messages"][-2:]], ["jobs", "apps"]
        )
        self.assertNotIn("candidate@example.test", json.dumps(outbound))

    def test_privacy_history_and_role(self):
        self.api.force_login(self.viewer)
        prior = Conversation.objects.create(
            owner=self.viewer, messages=[{"who": "Assistant", "text": "private policy"}]
        )
        self.responses = ['{"answer":"unknown"}', '{"answer":"unknown"}']
        self.assertEqual(
            self.chat(
                "Salary? contact me at someone@example.test",
                conversationId=str(prior.pk),
            ).status_code,
            200,
        )
        self.chat("And last week?", conversationId=str(prior.pk))
        payload = json.dumps(self.requests[-1])
        self.assertIn("Salary?", payload)
        self.assertNotIn("private policy", payload)
        self.assertNotIn("someone@example.test", payload)
        self.assertEqual(self.chat("Move applicant to Offer").status_code, 403)
        self.api.force_login(self.staff)
        self.assertEqual(
            self.chat("Salary?", conversationId=str(prior.pk)).status_code, 404
        )
        self.api.force_login(self.person.user)
        self.assertEqual(self.chat("Jobs?").status_code, 403)
        with self.assertRaises(Problem):
            tools.execute(tools.JOBS, "{}", self.person.user)

    def test_tool_validation_and_archiving(self):
        for name, args in [
            (tools.NOTICE, {"max_days": True}),
            (tools.NOTICE, {"max_days": -1}),
            (tools.NOTICE, {"max_days": 1, "job_id": "bad"}),
            (tools.JOBS, {"sql": "SELECT"}),
            ("update_stage", {}),
        ]:
            with self.subTest(name=name, args=args), self.assertRaises(Problem):
                tools.execute(name, json.dumps(args), self.staff)
        self.assertFalse(
            tools.execute(
                tools.NOTICE,
                json.dumps({"max_days": 7, "job_id": str(uuid4())}),
                self.viewer,
            )["records"]
        )
        self.app.archived_at = timezone.now()
        self.app.save()
        self.responses = [
            [call(tools.NOTICE, {"max_days": 7}, "apps")],
            '{"answer":"empty"}',
        ]
        self.chat("Who can join in a week?")
        self.assertEqual(
            Conversation.objects.get().messages[-1]["text"],
            "No matching records were found. Filters: max days=7",
        )

    def test_sequential_search_and_followup_requery(self):
        self.app.submitted.update(skills=["React"])
        self.app.save()
        self.responses = [
            [call("search_jobs", {"keyword": "fictional", "status": "Open"}, "jobs")],
            [
                call(
                    "search_candidates",
                    {"job_id": str(self.job.pk), "skills": ["React"]},
                    "apps",
                )
            ],
            json.dumps({"answer": "records", "ids": [str(self.app.pk)]}),
        ]
        cid = self.chat("Find React applicants for open fictional jobs").json()["id"]
        self.assertIn(str(self.job.pk), self.requests[1]["messages"][-1]["content"])
        self.app.recruiter_edits = {"notice": 11}
        self.app.save()
        self.responses = [
            [
                call(
                    "search_candidates",
                    {"job_id": str(self.job.pk), "skills": ["React"], "max_days": 10},
                    "refresh",
                )
            ],
            '{"answer":"empty"}',
        ]
        self.chat("Which of them can join within ten days?", conversationId=cid)
        self.assertIn("Previous searches", json.dumps(self.requests[-2]["messages"]))
        reply = Conversation.objects.get(pk=cid).messages[-1]
        self.assertIn("No matching records", reply["text"])
        self.assertIn("max days=10", reply["text"])

    def test_general_notice_search_recovers_from_unnecessary_clarification(self):
        self.responses = [
            '{"answer":"clarify"}',
            [call(tools.NOTICE, {}, "soon")],
            json.dumps({"answer": "records", "ids": [str(self.app.pk)]}),
        ]
        response = self.chat("Who can join soon?")
        reply = Conversation.objects.get(pk=response.json()["id"]).messages[-1]
        self.assertIn("max days=15", reply["text"])
        self.assertIn(str(self.app.pk), reply["sources"][0])

    def test_fabricated_citation(self):
        self.responses = [
            [call(tools.JOBS, {}, "jobs")],
            json.dumps({"answer": "records", "ids": [str(uuid4())]}),
        ]
        self.chat("Jobs?")
        self.assertEqual(Conversation.objects.get().messages[-1]["text"], agent.UNKNOWN)

    def test_bounded_rounds_and_errors_leave_no_turns(self):
        self.responses = [[call(tools.JOBS, {}, str(i))] for i in range(3)]
        self.assertEqual(self.chat("jobs").status_code, 422)
        for failure, code in [
            (429, 429),
            (401, 503),
            (404, 503),
            (500, 502),
            (httpx.ReadTimeout("private"), 504),
            (httpx.ConnectError("private"), 502),
            ("bad JSON", 502),
        ]:
            self.responses = [failure]
            response = self.chat("jobs")
            self.assertEqual(response.status_code, code)
            self.assertNotIn(b"private", response.content)
        self.assertFalse(Conversation.objects.exists())

    def test_cancel_is_local_and_final(self):
        result = self.chat(f"Move {self.app.pk} to Offer")
        proposal = Conversation.objects.get(pk=result.json()["id"]).messages[-1][
            "action"
        ]["id"]
        path = f"/api/assistant/actions/{proposal}/"
        self.assertEqual(self.api.post(path + "cancel").status_code, 200)
        self.assertEqual(self.api.post(path + "confirm").status_code, 409)
        self.app.refresh_from_db()
        self.assertEqual(self.app.stage, "Applied")
        self.assertFalse(self.requests)

    def test_replaying_request_id_reuses_completed_turn(self):
        turn = str(uuid4())
        self.responses = ['{"answer":"unknown"}']
        saved = self.chat("Salary?", requestId=turn).json()
        self.assertEqual(self.chat("Salary?", requestId=turn).json(), saved)
        self.assertEqual(self.chat("Jobs?", requestId=turn).status_code, 409)
        self.assertEqual(len(Conversation.objects.get().messages), 2)
        self.assertEqual(len(self.requests), 1)

    def test_client_configuration(self):
        cfg = client.Config.load()
        self.assertEqual(cfg.model, "test-model")
        self.assertEqual(cfg.tokens, 512)
        with (
            patch.dict(os.environ, GROQ_TIMEOUT_SECONDS="invalid"),
            self.assertRaises(Problem),
        ):
            client.Config.load()


class MissingKeyTests(FictionalWorkspace):
    def test_missing_key_does_not_break_history_or_persist(self):
        with patch.dict(os.environ, GROQ_API_KEY=""):
            response = self.chat("Who can join within one week?")
        self.assertEqual(response.status_code, 503)
        self.assertIn("GROQ_API_KEY", response.json()["message"])
        self.assertEqual(self.api.get("/api/assistant/conversations").json(), [])
