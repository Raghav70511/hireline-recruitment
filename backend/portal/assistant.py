import re
from uuid import UUID, uuid4
from datetime import timedelta
from django.utils import timezone
from apps.applications.models import Conversation, StageProposal, Stage
from apps.documents.models import Document, DocumentChunk
from django.db import transaction
from rest_framework.throttling import UserRateThrottle
from .ai import agent, tools
from .events import change_stage
from .http import endpoint, STAFF, Problem, require_writer
from . import read


@endpoint(["GET"], STAFF)
def history(request):
    return list(
        Conversation.objects.filter(owner=request.user)
        .order_by("-updated_at")
        .values("id", "messages")
    )


def local_answer(prompt, conversation, user):
    query = prompt.casefold()
    if re.search(r"\b(move|change|advance)\b", query):
        require_writer(user)
        matches = [
            r
            for r in (read.candidate(a) for a in read.applications())
            if r["id"] in query or (r["name"] and r["name"].casefold() in query)
        ]
        stages = [
            s for s in Stage.values if re.search(r"\b" + s.lower() + r"\b", query)
        ]
        if len(matches) != 1 or len(stages) != 1:
            return {
                "text": "Specify one application ID or full name and the destination stage."
            }
        r, stage = matches[0], stages[0]
        if r["stage"] == stage:
            return {"text": r["name"] + " is already in " + stage + "."}
        p = StageProposal.objects.create(
            conversation=conversation,
            application_id=r["id"],
            expected_version=r["version"],
            previous=r["stage"],
            proposed=stage,
        )
        return {
            "text": "Review the proposed stage change.",
            "action": {
                "id": str(p.pk),
                "candidateId": r["id"],
                "name": r["name"],
                "from": p.previous,
                "to": stage,
                "version": p.expected_version,
                "status": p.status,
            },
        }


class ChatThrottle(UserRateThrottle):
    rate = "12/minute"
    scope = "assistant"


def already_saved(conversation, turn_id, prompt):
    for message in conversation.messages:
        if message.get("id") == turn_id:
            if message["who"] != "You" or message["text"] != prompt:
                raise Problem("This request identifier has already been used.", 409)
            return True
    return False


@endpoint(["POST"], STAFF, atomic=False)
def chat(request):
    prompt = request.data.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 4000:
        raise Problem("Enter a question up to 4000 characters.")
    if not ChatThrottle().allow_request(request, None):
        raise Problem("Too many assistant requests. Try again in a minute.", 429)
    prompt = prompt.strip()
    cid = request.data.get("conversationId")
    try:
        turn_id = (
            str(UUID(str(request.data["requestId"])))
            if "requestId" in request.data
            else str(uuid4())
        )
    except ValueError:
        raise Problem("Invalid assistant request identifier.") from None
    owned = Conversation.objects.filter(owner=request.user)
    snapshot = owned.get(pk=cid) if cid else owned.filter(pk=turn_id).first()
    if snapshot and already_saved(snapshot, turn_id, prompt):
        return {"id": str(snapshot.pk)}
    if snapshot and not cid:
        raise Problem("This conversation identifier is already in use.", 409)
    query = prompt.casefold()
    if re.search(r"\b(move|change|advance)\b", query):
        mode = "local proposal"
    else:
        mode = "groq"
    if mode == "groq":
        reply = agent.answer(
            prompt, snapshot.messages if snapshot else [], request.user
        )
    with transaction.atomic():
        tools.authorize(request.user)
        c = (
            owned.select_for_update().get(pk=cid)
            if cid
            else owned.select_for_update().get_or_create(
                pk=turn_id, owner=request.user
            )[0]
        )
        if already_saved(c, turn_id, prompt):
            return {"id": str(c.pk)}
        if snapshot and c.updated_at != snapshot.updated_at:
            raise Problem("This conversation changed. Refresh and retry.", 409)
        if mode != "groq":
            reply = local_answer(prompt, c, request.user)
        if refs := reply.get("documentSources"):
            doc_ids = {ref["documentId"] for ref in refs}
            active = (
                Document.objects.select_for_update()
                .filter(pk__in=doc_ids, archived=False, status="Ready")
                .order_by("pk")
            )
            active_ids = list(active.values_list("pk", flat=True))
            chunk_ids = {ref["chunkId"] for ref in refs}
            if DocumentChunk.objects.filter(
                pk__in=chunk_ids, document_id__in=active_ids
            ).count() != len(chunk_ids):
                reply = {"text": agent.POLICY_UNKNOWN}
        c.messages.extend(
            [
                {"who": "You", "id": turn_id, "text": prompt, "mode": mode},
                {"who": "Assistant", "id": str(uuid4()), "mode": mode, **reply},
            ]
        )
        c.save(update_fields=["messages", "updated_at"])
    return {"id": str(c.pk)}


@endpoint(["POST"], ("Recruiter",))
def action(request, pk, decision):
    if decision not in ("confirm", "cancel"):
        raise Problem("Unknown decision.")
    p = StageProposal.objects.select_for_update(of=("self",)).get(
        pk=pk, conversation__owner=request.user
    )
    if p.status != "pending":
        raise Problem("This proposal has already been resolved.", 409)
    c = Conversation.objects.select_for_update().get(pk=p.conversation_id)
    if decision == "confirm":
        a = read.applications().select_for_update(of=("self",)).get(pk=p.application_id)
        if (
            a.version != p.expected_version
            or a.stage != p.previous
            or timezone.now() - p.created_at > timedelta(minutes=15)
        ):
            raise Problem("The proposal is stale. Request a new proposal.", 409)
        change_stage(a, p.proposed, request.user, "approved_ai")
    p.status = "confirmed" if decision == "confirm" else "cancelled"
    p.save(update_fields=["status", "updated_at"])
    for message in c.messages:
        if message.get("action", {}).get("id") == str(pk):
            message["action"]["status"] = p.status
    c.save(update_fields=["messages", "updated_at"])
    return {"status": p.status}
