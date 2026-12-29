"""Auth / accounts / admin tests against a throwaway SQLite database."""
import os
import tempfile
import unittest

from app import accounts


class TestAuth(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        cls.tmp.close()
        os.unlink(cls.tmp.name)
        accounts.set_db_path(cls.tmp.name)
        accounts.init_db()

    @classmethod
    def tearDownClass(cls):
        accounts.set_db_path(None)
        if os.path.exists(cls.tmp.name):
            os.unlink(cls.tmp.name)

    def test_demo_accounts_seeded(self):
        admin = accounts.login("admin@namamigange.in", "Admin@123")
        self.assertEqual(admin["user"]["role"], "admin")
        citizen = accounts.login("citizen@namamigange.in", "Citizen@123")
        self.assertEqual(citizen["user"]["role"], "user")
        me = accounts.me(citizen["token"])
        self.assertIn("varanasi", me["subscriptions"])

    def test_register_login_me_logout(self):
        result = accounts.register("Test User", "test@example.com",
                                   "password123")
        self.assertEqual(result["user"]["email"], "test@example.com")
        self.assertNotIn("password_hash", result["user"])
        token = result["token"]
        self.assertEqual(accounts.me(token)["user"]["name"], "Test User")
        accounts.logout(token)
        with self.assertRaises(accounts.ApiError) as ctx:
            accounts.me(token)
        self.assertEqual(ctx.exception.status, 401)

    def test_register_validation_and_duplicate(self):
        with self.assertRaises(accounts.ApiError) as ctx:
            accounts.register("X", "not-an-email", "short")
        self.assertEqual(ctx.exception.status, 400)
        accounts.register("Dup User", "dup@example.com", "password123")
        with self.assertRaises(accounts.ApiError) as ctx:
            accounts.register("Dup Again", "dup@example.com", "password123")
        self.assertEqual(ctx.exception.status, 409)

    def test_wrong_password_rejected(self):
        accounts.register("Wrong Pw", "wrongpw@example.com", "password123")
        with self.assertRaises(accounts.ApiError) as ctx:
            accounts.login("wrongpw@example.com", "wrong-password")
        self.assertEqual(ctx.exception.status, 401)
        with self.assertRaises(accounts.ApiError):
            accounts.login("nobody@example.com", "password123")

    def test_password_is_hashed_not_plain(self):
        stored = accounts.hash_password("password123")
        self.assertNotIn("password123", stored)
        self.assertTrue(accounts.verify_password("password123", stored))
        self.assertFalse(accounts.verify_password("nope", stored))

    def test_admin_access_denied_for_user(self):
        user = accounts.login("citizen@namamigange.in", "Citizen@123")
        for fn in (accounts.admin_users, accounts.admin_counts):
            with self.assertRaises(accounts.ApiError) as ctx:
                fn(user["token"])
            self.assertEqual(ctx.exception.status, 403)
        with self.assertRaises(accounts.ApiError) as ctx:
            accounts.admin_broadcast(user["token"], "varanasi", "Hi",
                                     "message", "info", {"varanasi"})
        self.assertEqual(ctx.exception.status, 403)

    def test_subscribe_and_admin_broadcast_reaches_user(self):
        user = accounts.register("Alert User", "alerts@example.com",
                                 "password123")
        accounts.subscribe(user["token"], "kanpur", {"kanpur", "varanasi"})
        self.assertEqual(accounts.list_subscriptions(user["user"]["id"]),
                         ["kanpur"])
        admin = accounts.login("admin@namamigange.in", "Admin@123")
        result = accounts.admin_broadcast(
            admin["token"], "kanpur", "Bathing advisory",
            "BOD is high at Kanpur today, avoid bathing.", "warning",
            {"kanpur", "varanasi"})
        self.assertGreaterEqual(result["recipients"], 1)
        alerts = accounts.my_alerts(user["token"], lambda sid: [])["alerts"]
        titles = [a["title"] for a in alerts]
        self.assertIn("Bathing advisory", titles)
        broadcast = [a for a in alerts if a["source"] == "broadcast"][0]
        accounts.mark_alert_read(user["token"], broadcast["id"])

    def test_admin_deactivate_blocks_login(self):
        user = accounts.register("Block Me", "block@example.com",
                                 "password123")
        admin = accounts.login("admin@namamigange.in", "Admin@123")
        updated = accounts.admin_toggle_active(admin["token"],
                                               user["user"]["id"])
        self.assertFalse(updated["user"]["is_active"])
        with self.assertRaises(accounts.ApiError) as ctx:
            accounts.login("block@example.com", "password123")
        self.assertEqual(ctx.exception.status, 403)
        with self.assertRaises(accounts.ApiError):
            accounts.me(user["token"])  # existing token also stops working
        accounts.admin_toggle_active(admin["token"], user["user"]["id"])
        self.assertIn("token", accounts.login("block@example.com",
                                              "password123"))

    def test_chat_history_saved_per_user(self):
        user = accounts.register("Chat User", "chat@example.com",
                                 "password123")
        accounts.save_chat(user["user"]["id"], "Is Varanasi safe?",
                           "No, BOD is high.", "varanasi")
        history = accounts.chat_history(user["token"])["history"]
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["question"], "Is Varanasi safe?")


if __name__ == "__main__":
    unittest.main()
