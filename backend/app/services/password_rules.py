"""Refuse new passwords that are long enough but among the first ones tried."""
import re

COMMON = {"password", "passwordpassword", "passw0rd", "qwerty", "qwertyuiop", "qwertyuiopasdfghjkl", "asdfghjkl", "iloveyou", "letmein", "welcome", "admin",
          "administrator", "sunshine", "football", "baseball", "superman", "princess", "monkey", "dragon", "trustno", "movienight", "abc", "qazwsx", "qazwsxedc", "changeme", "abcabc"}
RUNS = ("1234567890" * 13, "9876543210" * 13, "abcdefghijklmnopqrstuvwxyz" * 5)


def weak_password(password: str, username: str) -> str | None:
    """The reason a password is refused, or None when it is acceptable."""
    plain = password.casefold()
    letters = re.sub(r"[^a-z0-9]", "", plain)
    if len(username) >= 4 and username in plain:
        return "Choose a password that does not contain your username"
    if len(set(plain)) < 5 or (letters and any(letters in run for run in RUNS)) or re.sub(r"^\d+|\d+$", "", letters) in COMMON:
        return "That password is too easy to guess. Try a few unrelated words"
    return None
