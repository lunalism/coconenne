"""Mocked tests for scripts/telegram-setup.py. No network: the module's HTTP opener is replaced.

Run:  python3 -I tests/python/telegram_setup_test.py
"""

import contextlib
import importlib.util
import io
import json
import socket
import sys
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("telegram_setup", ROOT / "scripts" / "telegram-setup.py")
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)

TOKEN = "123456789:TEST_ONLY_not_a_real_bot_token_abcdef"
CHAT = "100000001"
SECRET_PART = TOKEN.split(":", 1)[1]


class Answer:
    def __init__(self, payload):
        self.body = payload if isinstance(payload, bytes) else json.dumps(payload).encode()

    def read(self):
        return self.body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def http_error(code):
    body = json.dumps({"ok": False, "description": f"Bad thing for bot{TOKEN} chat {CHAT}"}).encode()
    return urllib.error.HTTPError("redacted", code, "error", {}, io.BytesIO(body))


class FakeOpener:
    """Answers by Telegram method name; records every request."""

    def __init__(self, answers):
        self.answers = answers
        self.calls = []

    def open(self, request, timeout=None):
        url = request.full_url
        assert url.startswith("https://api.telegram.org/bot"), "only the Telegram API is called"
        method = url.rsplit("/", 1)[1]
        body = json.loads(request.data.decode()) if request.data else None
        self.calls.append({"method": method, "body": body, "timeout": timeout, "url": url})
        answer = self.answers.get(method)
        if answer is None:
            raise AssertionError(f"unexpected Telegram method {method}")
        if isinstance(answer, BaseException) or (isinstance(answer, type) and issubclass(answer, BaseException)):
            raise answer
        return Answer(answer)

    def methods(self):
        return [call["method"] for call in self.calls]


OK_ME = {"ok": True, "result": {"is_bot": True, "username": "coconenne_test_bot", "id": 123456789}}
OK_CHAT = {"ok": True, "result": {"id": int(CHAT), "type": "private", "first_name": "Synthetic"}}
OK_SEND = {"ok": True, "result": {"message_id": 7, "chat": {"id": int(CHAT)}}}


def run_helper(argv, answers, secrets=(TOKEN, CHAT), typed=("SEND",), tty=True):
    """Runs the helper as main would. Returns (exit code, combined output, opener)."""
    opener = FakeOpener(answers)
    hidden = iter(secrets)
    visible = iter(typed)
    out, err = io.StringIO(), io.StringIO()
    with mock.patch.object(setup, "OPENER", opener), \
            mock.patch.object(setup.getpass, "getpass", lambda prompt="": next(hidden)), \
            mock.patch("builtins.input", lambda prompt="": next(visible)), \
            mock.patch.object(sys.stdin, "isatty", lambda: tty), \
            contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        try:
            code = setup.run(argv)
        except setup.SetupError as error:
            print(f"Error: {error}", file=sys.stderr)
            code = 1
    return code, out.getvalue() + err.getvalue(), opener


class TestSend(unittest.TestCase):
    def assert_no_secrets(self, output):
        self.assertNotIn(TOKEN, output)
        self.assertNotIn(SECRET_PART, output)
        self.assertNotIn(CHAT, output, "the full chat ID is never shown in --test-send")
        self.assertNotIn("api.telegram.org", output)
        self.assertNotIn("Bad thing", output, "no raw API description")
        self.assertNotIn("message_id", output, "no raw API response")

    def test_confirmed_send_makes_exactly_one_plain_text_call(self):
        code, output, opener = run_helper(["--test-send"], {"getMe": OK_ME, "getChat": OK_CHAT, "sendMessage": OK_SEND})
        self.assertEqual(code, 0)
        self.assertEqual(opener.methods(), ["getMe", "getChat", "sendMessage"])
        send = opener.calls[2]
        self.assertEqual(send["body"]["text"], "✅ coconenne 텔레그램 연결 확인용 테스트입니다. 실제 주문이나 입금 요청이 아닙니다.")
        self.assertEqual(send["body"]["chat_id"], int(CHAT))
        self.assertNotIn("parse_mode", send["body"])
        self.assertNotIn("reply_markup", send["body"])
        self.assertEqual(send["timeout"], setup.SEND_TIMEOUT)
        self.assertIn("@coconenne_test_bot", output)
        self.assertIn("ID ending …0001", output)
        self.assertIn("accepted", output)
        self.assertNotIn("Synthetic", output, "the recipient's name is not shown")
        self.assert_no_secrets(output)

    def test_anything_but_SEND_cancels_without_sending(self):
        for typed in ("y", "yes", "send", "", "SEND!", "SEND SEND"):
            code, output, opener = run_helper(["--test-send"], {"getMe": OK_ME, "getChat": OK_CHAT, "sendMessage": OK_SEND}, typed=(typed,))
            self.assertEqual(code, 1)
            self.assertNotIn("sendMessage", opener.methods(), typed)
            self.assertIn("Nothing was sent", output)

    def test_timeout_is_uncertain_and_not_retried(self):
        for failure in (urllib.error.URLError(socket.timeout("timed out")), socket.timeout("timed out"), TimeoutError()):
            code, output, opener = run_helper(["--test-send"], {"getMe": OK_ME, "getChat": OK_CHAT, "sendMessage": failure})
            self.assertEqual(code, 3)
            self.assertEqual(opener.methods().count("sendMessage"), 1, "no automatic retry")
            self.assertIn("MAY have arrived", output)
            self.assertIn("Check the Telegram chat before running this again", output)
            self.assert_no_secrets(output)

    def test_server_error_dropped_connection_and_unreadable_answer_are_uncertain(self):
        cases = [http_error(502), urllib.error.URLError(ConnectionResetError()), b"<html>not json</html>", ConnectionResetError()]
        for failure in cases:
            code, output, opener = run_helper(["--test-send"], {"getMe": OK_ME, "getChat": OK_CHAT, "sendMessage": failure})
            self.assertEqual(code, 3, repr(failure))
            self.assertEqual(opener.methods().count("sendMessage"), 1)
            self.assertIn("MAY have arrived", output)
            self.assert_no_secrets(output)

    def test_interrupt_during_send_is_uncertain(self):
        code, output, opener = run_helper(["--test-send"], {"getMe": OK_ME, "getChat": OK_CHAT, "sendMessage": KeyboardInterrupt()})
        self.assertEqual(code, 3)
        self.assertIn("MAY have arrived", output)

    def test_refusals_say_not_sent(self):
        for status in (400, 403, 429):
            code, output, opener = run_helper(["--test-send"], {"getMe": OK_ME, "getChat": OK_CHAT, "sendMessage": http_error(status)})
            self.assertEqual(code, 1)
            self.assertEqual(opener.methods().count("sendMessage"), 1)
            self.assertIn(f"Not sent (HTTP {status}", output)
            self.assert_no_secrets(output)
        code, output, opener = run_helper(["--test-send"], {"getMe": OK_ME, "getChat": OK_CHAT, "sendMessage": {"ok": False}})
        self.assertEqual(code, 1)
        self.assertIn("Not sent (refused", output)
        code, output, opener = run_helper(["--test-send"], {"getMe": OK_ME, "getChat": OK_CHAT,
                                                            "sendMessage": urllib.error.URLError(socket.gaierror("no dns"))})
        self.assertEqual(code, 1)
        self.assertIn("Not sent (network: gaierror", output)

    def test_checks_before_sending(self):
        cases = [
            ({"getMe": http_error(401)}, "HTTP 401, the bot token was rejected"),
            ({"getMe": {"ok": True, "result": {"is_bot": False}}}, "not return a bot"),
            ({"getMe": OK_ME, "getChat": http_error(400)}, "getChat failed: HTTP 400"),
            ({"getMe": OK_ME, "getChat": {"ok": True, "result": {"id": int(CHAT), "type": "group"}}}, "not a private chat"),
        ]
        for answers, expected in cases:
            code, output, opener = run_helper(["--test-send"], answers)
            self.assertEqual(code, 1)
            self.assertNotIn("sendMessage", opener.methods())
            self.assertIn(expected, output)
            self.assert_no_secrets(output)

    def test_bad_inputs_make_no_calls(self):
        for secrets, expected in [(("not-a-token", CHAT), "does not look like a bot token"),
                                  ((TOKEN, "-1001234567890"), "positive number of a private chat"),
                                  ((TOKEN, "abc"), "positive number of a private chat"),
                                  ((TOKEN, ""), "positive number of a private chat")]:
            code, output, opener = run_helper(["--test-send"], {}, secrets=secrets)
            self.assertEqual(code, 1)
            self.assertEqual(opener.calls, [])
            self.assertIn(expected, output)
            self.assert_no_secrets(output)

    def test_needs_a_terminal_and_known_arguments(self):
        code, output, opener = run_helper(["--test-send"], {}, tty=False)
        self.assertEqual((code, opener.calls), (1, []))
        self.assertIn("interactive terminal", output)
        code, output, opener = run_helper(["--send", TOKEN], {})
        self.assertEqual((code, opener.calls), (1, []))
        self.assertIn("Usage", output)
        self.assertNotIn(TOKEN, output)

    def test_redirects_are_refused(self):
        handler = setup._NoRedirect()
        self.assertIsNone(handler.redirect_request(None, None, 302, "Found", {}, "https://elsewhere.example.test/"))


class DefaultMode(unittest.TestCase):
    def test_setup_check_never_sends(self):
        updates = {"ok": True, "result": [{"update_id": 1, "message": {"date": 1765500000, "text": "/start",
                                                                        "chat": {"id": int(CHAT), "type": "private"}}}]}
        code, output, opener = run_helper([], {"getMe": OK_ME, "getWebhookInfo": {"ok": True, "result": {"url": ""}},
                                               "getUpdates": updates}, secrets=(TOKEN,), typed=("y",))
        self.assertEqual(code, 0)
        self.assertEqual(opener.methods(), ["getMe", "getWebhookInfo", "getUpdates"])
        self.assertNotIn("offset", opener.calls[2]["body"])
        self.assertIn(f"TELEGRAM_CHAT_ID  {CHAT}", output, "this mode exists to show the chat ID")
        self.assertNotIn(TOKEN, output)

    def test_errors_show_no_api_description(self):
        code, output, opener = run_helper([], {"getMe": http_error(404)}, secrets=(TOKEN,))
        self.assertEqual(code, 1)
        self.assertIn("HTTP 404", output)
        self.assertNotIn("Bad thing", output)
        self.assertNotIn(SECRET_PART, output)


if __name__ == "__main__":
    unittest.main(verbosity=2)
