import json
from uuid import uuid4

from django.utils import timezone

from portal.ai import tools
from portal.http import Problem
from apps.applications.models import Application
from apps.jobs.models import Job
from .test_assistant_groq import FictionalWorkspace


class ExpandedToolsTests(FictionalWorkspace):
    def setUp(self):
        super().setUp()
        self.app.submitted.update(
            skills=["React", "C++"], experience=3, availability="Available"
        )
        self.app.save()
        self.second_job = Job.objects.create(
            created_by=self.staff,
            title="Other engineer",
            status="Closed",
            department="Demo",
            employment_type="Contract",
            location="Remote",
            experience_requirement="Junior",
        )
        self.second = Application.objects.create(
            profile=self.person,
            job=self.second_job,
            source="manual",
            submitted={
                "name": "Demo Person",
                "skills": "React Native,Python",
                "experience": 2,
            },
            stage="Interview",
            job_snapshot={},
        )

    def run_tool(self, tool, **args):
        return tools.execute(tool, json.dumps(args), self.viewer)

    def test_job_queries_and_details(self):
        self.assertEqual(
            [r["id"] for r in self.run_tool(tools.JOBS)["records"]], [str(self.job.pk)]
        )
        rows = self.run_tool(
            "search_jobs",
            keyword="engineer",
            location="remote",
            department="demo",
            employment_type="Contract",
            limit=1,
        )
        self.assertTrue(rows["more"])
        detail = self.run_tool("get_job_details", job_id=str(self.second_job.pk))[
            "records"
        ][0]
        self.assertEqual(detail["applications"], 1)
        self.assertEqual(detail["stages"]["Interview"], 1)
        self.assertEqual(detail["experience_requirement"], "Junior")

    def test_combined_filters_and_overrides(self):
        args = dict(
            skills=["react", "C++"],
            min_experience=2,
            max_experience=3,
            max_days=7,
            stage="Applied",
            name="person",
            availability="Available",
            job_title="fictional",
            job_id=str(self.job.pk),
        )
        self.assertEqual(
            [r["id"] for r in self.run_tool("search_candidates", **args)["records"]],
            [str(self.app.pk)],
        )
        self.assertFalse(
            self.run_tool("search_candidates", **dict(args, max_days=6))["records"]
        )
        self.assertEqual(
            len(self.run_tool("search_candidates", skills=["React"])["records"]), 1
        )
        self.assertEqual(
            len(self.run_tool("search_candidates", skills=["python"])["records"]), 1
        )
        self.assertEqual(self.run_tool(tools.NOTICE)["filters"], {"max_days": 15})
        self.app.recruiter_edits = {"notice": None}
        self.app.save()
        self.assertFalse(self.run_tool(tools.NOTICE)["records"])

    def test_identifiers_ambiguity_and_archive(self):
        for args in ({"name": "Demo"}, {"candidate_id": str(self.person.pk)}):
            result = self.run_tool("get_candidate_details", **args)
            self.assertTrue(result["ambiguous"])
            self.assertEqual(len(result["records"]), 2)
        self.assertEqual(
            self.run_tool("get_application_status", application_id=str(self.second.pk))[
                "records"
            ][0]["stage"],
            "Interview",
        )
        self.second.archived_at = timezone.now()
        self.second.save()
        self.assertFalse(
            self.run_tool("get_application_status", application_id=str(self.second.pk))[
                "records"
            ]
        )
        self.assertEqual(
            len(self.run_tool("get_candidate_details", name="Demo")["records"]), 1
        )
        self.assertFalse(
            self.run_tool("get_job_details", job_id=str(uuid4()))["records"]
        )

    def test_aggregate_counts_include_all_records(self):
        for args, count in [
            ({}, 2),
            ({"job_id": str(self.job.pk)}, 1),
            ({"skills": ["React"], "stage": "Interview"}, 0),
        ]:
            row = self.run_tool("get_pipeline_summary", **args)["records"][0]
            self.assertEqual(row["total"], count)
            self.assertEqual(sum(row["stages"].values()), count)
        self.assertEqual(
            self.run_tool("get_pipeline_summary")["records"][0]["stages"]["Interview"],
            1,
        )

    def test_invalid_filters_and_revoked_role(self):
        for tool, args in [
            ("get_candidate_details", {}),
            (
                "get_candidate_details",
                {"name": "A", "application_id": str(self.app.pk)},
            ),
            ("search_jobs", {"status": "bad"}),
            ("search_jobs", {"limit": 13}),
            ("search_candidates", {"skills": ["X"] * 9}),
            ("search_candidates", {"max_experience": -1}),
            ("search_candidates", {"stage": "screen"}),
            ("search_candidates", {"min_experience": 5, "max_experience": 1}),
            ("search_jobs", {"keyword": "a" * 121}),
            ("search_candidates", {"role": "Recruiter"}),
        ]:
            with self.subTest(tool=tool, args=args), self.assertRaises(Problem):
                self.run_tool(tool, **args)
        self.viewer.is_active = False
        self.viewer.save()
        for tool in tools.REGISTRY:
            with self.subTest(tool=tool), self.assertRaises(Problem) as error:
                self.run_tool(tool)
            self.assertEqual(error.exception.status, 403)
