#!/usr/bin/env python3
"""Interactive, read-only Telegram setup check for COCONENNE operator notifications.

Run in your own terminal:  python3 -I scripts/telegram-setup.py

- The bot token is read with hidden input from the terminal. It is never taken
  from arguments or environment, never printed, never written to disk.
- Calls getMe, getWebhookInfo and (only when no webhook is set) getUpdates.
  Nothing is changed on Telegram: no webhook removal, no offset acknowledgement,
  no messages sent.
- Shows only the bot username and private chat IDs (with message counts and
  times). No message text, names, usernames or raw updates are shown.
"""

import getpass
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

API_HOST = "https://api.telegram.org"
TOKEN_RE = re.compile(r"^\d{5,}:[A-Za-z0-9_-]{30,}$")
SEOUL = timezone(timedelta(hours=9))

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
        with urllib.request.urlopen(request, timeout=20) as response:
            payload = json.loads(response.read().decode())
    except urllib.error.HTTPError as error:
        description = ""
        try:
            description = json.loads(error.read().decode()).get("description", "")
        except Exception:
            pass
        raise SetupError(redact(f"{method} failed: HTTP {error.code} {description}".strip(), token)) from None
    except urllib.error.URLError as error:
        raise SetupError(redact(f"{method} failed: network error ({type(error.reason).__name__})", token)) from None
    except Exception as error:
        raise SetupError(redact(f"{method} failed: {type(error).__name__}", token)) from None
    if not payload.get("ok"):
        raise SetupError(redact(f"{method} refused: {payload.get('description', 'unknown error')}", token))
    return payload["result"]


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


if __name__ == "__main__":
    try:
        sys.exit(main())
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
