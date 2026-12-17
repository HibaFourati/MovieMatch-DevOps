import pytest
from pydantic import ValidationError

from backend.api import MemberPreferences


@pytest.mark.parametrize(
    "name",
    ["", " ", "   ", "\t\n"],
)
def test_empty_member_names_are_rejected(name):
    with pytest.raises(ValidationError):
        MemberPreferences(
            name=name,
            preferred_genres=["Action"],
        )


def test_member_name_is_trimmed():
    member = MemberPreferences(
        name="  Hiba  ",
        preferred_genres=["Action"],
    )

    assert member.name == "Hiba"
