#!/usr/bin/env python3
"""Interactive Telegram setup check for COCONENNE operator notifications.

Run in your own terminal:

  python3 -I scripts/telegram-setup.py              read-only: find the chat ID
  python3 -I scripts/telegram-setup.py --test-send  send ONE connectivity test

- The bot token is read with hidden input from the terminal. It is never taken
  from arguments or environment, never printed, never written to disk.
- Default mode calls getMe, getWebhookInfo and (only when no webhook is set)
  getUpdates. Nothing is changed on Telegram: no webhook removal, no offset
  acknowledgement, no messages sent. Shows only the bot username and private
  chat IDs (with message counts and times). No message text, names, usernames
  or raw updates are shown.
- --test-send reads the token and the chat ID (both hidden), checks the bot
  (getMe) and that the chat is private (getChat), shows the bot and the last
  digits of the chat ID, and only after you type SEND makes exactly one
  sendMessage call with TEST_MESSAGE (plain text). No order, no database, no
  automatic retry. If the outcome is uncertain it says so: check Telegram
  before running it again.
- Never shown: the token, request URLs, full chat IDs (in --test-send), or raw
  API responses (errors show the HTTP status and a fixed hint only).
  Redirects are refused.
"""

import getpass
import json
import re
import socket
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

API_HOST = "https://api.telegram.org"
TOKEN_RE = re.compile(r"^\d{5,}:[A-Za-z0-9_-]{30,}$")
CHAT_RE = re.compile(r"^\d{1,20}$")  # private chats have positive IDs
SEOUL = timezone(timedelta(hours=9))
SEND_TIMEOUT = 15
TEST_MESSAGE = "✅ coconenne 텔레그램 연결 확인용 테스트입니다. 실제 주문이나 입금 요청이 아닙니다."

HTTP_HINTS = {
    400: "request refused (check the chat ID, and that you pressed Start in the bot chat)",
    401: "the bot token was rejected",
    403: "the bot cannot message this chat (blocked, or the chat never started the bot)",
    404: "the bot token was rejected",
    409: "conflict (a webhook is set on this bot)",
    429: "Telegram rate limit; wait a minute",
}


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Refuse redirects: a 3xx becomes an HTTPError instead of a second request."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(_NoRedirect)

# Never show tracebacks: they could include request objects or URLs.
sys.tracebacklimit = 0


class SetupError(Exception):
    pass


def redact(text, token):
    text = str(text)
    if token:
        text = text.replace(token, "[REDACTED]")
        secret_part = token.split(":", 1)[-1]
        if secret_part:
            text = text.replace(secret_part, "[REDACTED]")
    return re.sub(r"bot\d+:[A-Za-z0-9_-]+", "bot[REDACTED]", text)


def call(token, method, params=None):
    body = json.dumps(params or {}).encode()
    request = urllib.request.Request(
        f"{API_HOST}/bot{token}/{method}",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with OPENER.open(request, timeout=20) as response:
            payload = json.loads(response.read().decode())
    except urllib.error.HTTPError as error:
        hint = HTTP_HINTS.get(error.code, "redirect refused" if 300 <= error.code < 400 else "unexpected answer")
        raise SetupError(f"{method} failed: HTTP {error.code}, {hint}.") from None
    except urllib.error.URLError as error:
        raise SetupError(f"{method} failed: network error ({type(error.reason).__name__}).") from None
    except Exception as error:
        raise SetupError(redact(f"{method} failed: {type(error).__name__}", token)) from None
    if not isinstance(payload, dict) or payload.get("ok") is not True:
        raise SetupError(f"{method} refused by Telegram.")
    return payload["result"]


def mask_chat(chat_id):
    """Last digits only, for on-screen confirmation."""
    return "…" + chat_id[-4:] if len(chat_id) > 4 else "…" + chat_id[-2:]


def send_once(token, chat_id):
    """Exactly one sendMessage call, never retried.

    Returns (outcome, code): 'accepted'; 'not_sent' (Telegram refused, or the
    request could not leave this machine); or 'uncertain' (timeout, dropped
    connection, server error or unreadable answer: it may have arrived).
    """
    body = json.dumps({
        "chat_id": int(chat_id),
        "text": TEST_MESSAGE,
        "link_preview_options": {"is_disabled": True},
    }).encode()
    request = urllib.request.Request(
        f"{API_HOST}/bot{token}/sendMessage",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with OPENER.open(request, timeout=SEND_TIMEOUT) as response:
            raw = response.read()
    except urllib.error.HTTPError as error:
        if error.code >= 500:
            return "uncertain", f"HTTP {error.code}"
        return "not_sent", f"HTTP {error.code}"
    except urllib.error.URLError as error:
        if isinstance(error.reason, (socket.gaierror, ConnectionRefusedError)):
            return "not_sent", "network: " + type(error.reason).__name__
        if isinstance(error.reason, (socket.timeout, TimeoutError)):
            return "uncertain", "timeout"
        return "uncertain", "network: " + type(error.reason).__name__
    except (socket.timeout, TimeoutError):
        return "uncertain", "timeout"
    except Exception as error:
        return "uncertain", type(error).__name__
    try:
        payload = json.loads(raw.decode())
    except Exception:
        return "uncertain", "unreadable answer"
    if isinstance(payload, dict) and payload.get("ok") is True:
        return "accepted", "ok"
    return "not_sent", "refused"


def test_send():
    if not sys.stdin.isatty():
        raise SetupError("Run this in an interactive terminal; the token is only read from hidden input.")
    print("One Telegram connectivity test. No order is created and nothing is saved.\n")
    token = getpass.getpass("Telegram bot token (input hidden): ").strip()
    if not TOKEN_RE.match(token):
        token = None
        raise SetupError("That does not look like a bot token (expected <digits>:<secret>). Nothing was sent.")
    chat_id = getpass.getpass("Recipient chat ID (input hidden): ").strip()
    if not CHAT_RE.match(chat_id):
        token = None
        raise SetupError("The chat ID must be the positive number of a private chat (groups are refused). Nothing was sent.")

    try:
        me = call(token, "getMe")
        if not me.get("is_bot"):
            raise SetupError("getMe did not return a bot account. Nothing was sent.")
        chat = call(token, "getChat", {"chat_id": int(chat_id)})
        if chat.get("type") != "private":
            raise SetupError("That chat is not a private chat with the bot. Nothing was sent.")

        print(f"\nBot:        @{me.get('username', '')}")
        print(f"Recipient:  private chat, ID ending {mask_chat(chat_id)}")
        print(f"Message:    {TEST_MESSAGE}")
        print("\nThis sends exactly one message, once. There is no automatic retry.")
        if ask("Type SEND to send it (anything else cancels): ") != "SEND":
            print("Cancelled. Nothing was sent.")
            return 1

        try:
            outcome, code = send_once(token, chat_id)
        except KeyboardInterrupt:
            outcome, code = "uncertain", "interrupted"
    finally:
        token = None

    if outcome == "accepted":
        print(
            "\nTelegram accepted the message. Open the chat to confirm it arrived\n"
            "(acceptance is not proof that it was read). Nothing was saved."
        )
        return 0
    if outcome == "not_sent":
        status = int(code[5:]) if code.startswith("HTTP ") else None
        hint = HTTP_HINTS.get(status, "") if status else ""
        print(f"\nNot sent ({code}{', ' + hint if hint else ''}). The message did not go out.", file=sys.stderr)
        return 1
    print(
        f"\nOutcome unknown ({code}). The message MAY have arrived.\n"
        "Check the Telegram chat before running this again; running it again\n"
        "could send a second test message. Nothing was saved.",
        file=sys.stderr,
    )
    return 3


def private_chats(updates):
    chats = {}
    for update in updates:
        for key in ("message", "edited_message"):
            message = update.get(key)
            if not isinstance(message, dict):
                continue
            chat = message.get("chat") or {}
            if chat.get("type") != "private" or not isinstance(chat.get("id"), int):
                continue
            entry = chats.setdefault(chat["id"], {"messages": 0, "start": False, "last": 0})
            entry["messages"] += 1
            entry["last"] = max(entry["last"], int(message.get("date") or 0))
            if str(message.get("text", "")).startswith("/start"):
                entry["start"] = True
    return sorted(chats.items(), key=lambda item: item[1]["last"], reverse=True)


def seoul_time(epoch):
    if not epoch:
        return "unknown time"
    return datetime.fromtimestamp(epoch, SEOUL).strftime("%Y-%m-%d %H:%M KST")


def ask(prompt):
    try:
        return input(prompt).strip()
    except EOFError:
        return ""


def main():
    if not sys.stdin.isatty():
        raise SetupError("Run this in an interactive terminal; the token is only read from hidden input.")

    token = getpass.getpass("Telegram bot token (input hidden): ").strip()
    if not TOKEN_RE.match(token):
        token = None
        raise SetupError("That does not look like a bot token (expected <digits>:<secret>). Nothing was sent.")

    try:
        me = call(token, "getMe")
        if not me.get("is_bot"):
            raise SetupError("getMe did not return a bot account.")
        username = me.get("username", "")
        print(f"\nBot: @{username}")

        webhook = call(token, "getWebhookInfo")
        if webhook.get("url"):
            host = re.sub(r"^(https?://[^/]+).*$", r"\1", webhook["url"])
            print(
                "\nSTOP: this bot already has a webhook configured"
                f" (host {host}, {webhook.get('pending_update_count', 0)} pending updates).\n"
                "While a webhook is set, Telegram refuses getUpdates, and something may\n"
                "already depend on this bot. Nothing was changed. Decide whether this bot\n"
                "is the right one (or create a dedicated bot with @BotFather) before going on."
            )
            return 2

        # No offset: updates are read, not acknowledged, so nothing is consumed.
        updates = call(token, "getUpdates", {"timeout": 0, "limit": 100})
    finally:
        token = None  # drop our reference as soon as the API work is done

    chats = private_chats(updates)
    if not chats:
        print(
            "\nNo private chat found in pending updates.\n"
            f"Open t.me/{username} in Telegram, press Start, send any short message,\n"
            "then run this again within 24 hours (Telegram keeps updates for 24 hours)."
        )
        return 1

    print("\nPrivate chats that messaged this bot (newest first):")
    for number, (chat_id, info) in enumerate(chats, 1):
        started = "pressed Start" if info["start"] else "no /start seen"
        print(f"  {number}. chat ID {chat_id}  ({info['messages']} message(s), last {seoul_time(info['last'])}, {started})")

    if len(chats) == 1:
        chosen = chats[0][0]
    else:
        choice = ask(f"\nSelect the intended recipient [1-{len(chats)}]: ")
        if not choice.isdigit() or not 1 <= int(choice) <= len(chats):
            raise SetupError("No valid selection. Nothing was saved.")
        chosen = chats[int(choice) - 1][0]

    print(f"\nSelected:\n  Bot username      @{username}\n  TELEGRAM_CHAT_ID  {chosen}")
    if ask("\nIs this the intended bot and recipient? [y/N]: ").lower() not in ("y", "yes"):
        print("Not confirmed. Nothing was saved.")
        return 1
    print(
        "\nConfirmed. Nothing was written anywhere. Enter TELEGRAM_BOT_TOKEN (from @BotFather)\n"
        "and the chat ID above in Vercel yourself, as described in the setup instructions."
    )
    return 0


def run(argv):
    if argv == ["--test-send"]:
        return test_send()
    if not argv:
        return main()
    raise SetupError("Usage: python3 -I scripts/telegram-setup.py [--test-send]")


if __name__ == "__main__":
    try:
        sys.exit(run(sys.argv[1:]))
    except SetupError as error:
        print(f"\nError: {error}", file=sys.stderr)
        sys.exit(1)
    except KeyboardInterrupt:
        print("\nCancelled. Nothing was saved.", file=sys.stderr)
        sys.exit(130)
    except BaseException as error:  # never let a traceback print request details
        if isinstance(error, SystemExit):
            raise
        print(f"\nUnexpected error ({type(error).__name__}); details suppressed.", file=sys.stderr)
        sys.exit(1)
