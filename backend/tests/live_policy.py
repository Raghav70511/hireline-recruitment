"""Opt in explicitly. Test database and private uploads are disposable."""

import os
from unittest import skipUnless
from apps.applications.models import Conversation
from .test_policy_rag import SAMPLES, PolicyWorkspace
from portal.ai.policy import UNKNOWN


@skipUnless(os.getenv("HIRELINE_LIVE_GROQ") == "1", "Live Groq opt-in required")
class LivePolicyTests(PolicyWorkspace):
    def test_policy_lifecycle(self):
        doc = self.upload(
            "Interview Policy.pdf", (SAMPLES / "Interview Policy.pdf").read_bytes()
        )
        self.assertEqual(doc.status, "Ready")

        def ask(prompt, cid=None):
            response = self.chat(prompt, conversationId=cid)
            self.assertEqual(response.status_code, 200, response.content)
            chat = Conversation.objects.get(pk=response.json()["id"])
            reply = chat.messages[-1]
            self.assertIn("search_documents", [q["tool"] for q in reply["queries"]])
            return reply, str(chat.pk)

        reply, cid = ask(
            "How many interview rounds are required under our interview policy?"
        )
        self.assertIn("two interview rounds", reply["text"].lower())
        self.assertIn("page 1", reply["sources"][0])
        self.assertEqual(
            reply["documentSources"][0]["chunkId"], str(doc.chunks.get().pk)
        )
        missing, _ = ask(
            "What is the travel reimbursement amount in our interview policy?"
        )
        self.assertEqual(missing["text"], UNKNOWN)
        self.api.delete("/api/documents/" + str(doc.pk))
        archived, _ = ask(
            "Check our current interview policy again. How many interview rounds are required?",
            cid,
        )
        self.assertEqual(archived["text"], UNKNOWN)
