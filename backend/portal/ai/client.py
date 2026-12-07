"""Server-only provider configuration, validated on the first call of each turn."""

import os
from dataclasses import dataclass

import groq

from portal.http import Problem


def bounded_env(name, default, maximum):
    try:
        value = int(os.getenv(name, str(default)))
        if 1 <= value <= maximum:
            return value
    except ValueError:
        pass
    raise Problem(f"Configure {name} between 1 and {maximum}.", 503)


@dataclass(frozen=True)
class Config:
    model: str
    timeout: int
    rounds: int
    tokens: int

    @classmethod
    def load(cls):
        model = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b").strip()
        if not model or len(model) > 200:
            raise Problem("Configure GROQ_MODEL on the backend.", 503)
        return cls(
            model,
            bounded_env("GROQ_TIMEOUT_SECONDS", 30, 60),
            bounded_env("GROQ_MAX_TOOL_ROUNDS", 5, 5),
            bounded_env("GROQ_MAX_COMPLETION_TOKENS", 1024, 4096),
        )


def client(config):
    key = os.getenv("GROQ_API_KEY", "").strip()
    if not key:
        raise Problem(
            "Configure GROQ_API_KEY on the backend to use the AI assistant.", 503
        )
    return groq.Groq(
        api_key=key,
        base_url="https://api.groq.com",
        timeout=config.timeout,
        max_retries=0,
        _strict_response_validation=True,
    )


def completion(api, config, messages, tools, timeout=None):
    try:
        response = api.chat.completions.create(
            model=config.model,
            messages=messages,
            **(
                {"tools": tools, "tool_choice": "auto"}
                if tools
                else {"response_format": {"type": "json_object"}}
            ),
            max_completion_tokens=config.tokens,
            timeout=config.timeout if timeout is None else min(config.timeout, timeout),
        )
    except groq.RateLimitError:
        raise Problem("The AI provider is busy. Please try again later.", 429) from None
    except groq.APITimeoutError:
        raise Problem("The AI request timed out. Please try again.", 504) from None
    except (groq.AuthenticationError, groq.PermissionDeniedError, groq.NotFoundError):
        raise Problem(
            "Check the backend Groq key and configured model access.", 503
        ) from None
    except (groq.APIError, ValueError):
        raise Problem("The AI provider could not complete this request.", 502) from None
    if not response.choices or response.choices[0].finish_reason not in (
        "stop",
        "tool_calls",
    ):
        raise Problem("The AI provider returned an incomplete response.", 502)
    return response.choices[0].message
