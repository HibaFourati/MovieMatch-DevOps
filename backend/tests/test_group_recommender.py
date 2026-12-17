import pandas as pd
import pytest

from backend.group_recommender import GroupMovieRecommender
from backend.recommender import MovieRecommender


@pytest.fixture  # prépare automatiquement les données nécessaires aux tests.
def group_recommender(tmp_path):
    """Creates a recommender with a small test dataset."""

    movies = pd.DataFrame(
        {
            "movieId": [1, 2, 3],
            "title": ["Action Movie", "Comedy Movie", "Mixed Movie"],
            "genres": ["Action", "Comedy", "Action|Comedy"],
        }
    )

    ratings = pd.DataFrame(
        [{"movieId": movie_id, "rating": 4.0} for movie_id in [1, 2, 3] for _ in range(12)]
    )

    movies_file = tmp_path / "movies.csv"
    ratings_file = tmp_path / "ratings.csv"

    movies.to_csv(movies_file, index=False)
    ratings.to_csv(ratings_file, index=False)

    individual = MovieRecommender(
        movies_file=movies_file,
        ratings_file=ratings_file,
    )

    return GroupMovieRecommender(individual)


@pytest.fixture
def valid_members():
    return {
        "Hiba": ["Action"],
        "Dyhia": ["Comedy"],
    }


def test_group_recommendations_work(group_recommender, valid_members):
    results = group_recommender.recommend(valid_members)

    # assert : vérifie qu'un résultat respecte une condition.
    assert not results.empty
    assert len(results) == 3
    assert "group_match_percentage" in results.columns
    assert "preference_Hiba" in results.columns
    assert "preference_Dyhia" in results.columns


def test_recommendations_are_sorted(group_recommender, valid_members):
    results = group_recommender.recommend(valid_members)

    scores = results["group_match_percentage"].tolist()

    assert scores == sorted(scores, reverse=True)


def test_one_member_is_rejected(group_recommender):
    # pytest.raises : vérifie qu'une erreur est bien déclenchée.
    with pytest.raises(ValueError, match="au moins deux membres"):
        group_recommender.recommend({"Hiba": ["Action"]})


def test_empty_preferences_are_rejected(group_recommender):
    members = {
        "Hiba": [],
        "Dyhia": ["Comedy"],
    }

    with pytest.raises(ValueError, match="liste de genres non vide"):
        group_recommender.recommend(members)


def test_preferences_must_be_a_list(group_recommender):
    members = {
        "Hiba": "Action",
        "Dyhia": ["Comedy"],
    }

    with pytest.raises(ValueError, match="liste de genres non vide"):
        group_recommender.recommend(members)


def test_genres_must_be_strings(group_recommender):
    members = {
        "Hiba": [123],
        "Dyhia": ["Comedy"],
    }

    with pytest.raises(ValueError, match="chaînes de caractères"):
        group_recommender.recommend(members)


def test_unknown_genres_are_rejected(group_recommender):
    members = {
        "Hiba": ["UnknownGenre"],
        "Dyhia": ["Comedy"],
    }

    with pytest.raises(ValueError, match="Genres inconnus"):
        group_recommender.recommend(members)


@pytest.mark.parametrize(
    "kwargs",
    [
        {"number_of_results": 0},
        {"number_of_results": -5},
        {"number_of_results": 1.5},
        {"minimum_ratings": -1},
        {"minimum_ratings": 1.5},
    ],
)  # permet de tester plusieurs valeurs invalides avec une seule fonction de test.
def test_invalid_numeric_parameters_are_rejected(group_recommender, valid_members, kwargs):
    with pytest.raises(ValueError):
        group_recommender.recommend(valid_members, **kwargs)


def test_explanation_with_matching_genres():
    recommender = GroupMovieRecommender(None)

    result = recommender.explain_movie(
        "Action|Comedy",
        ["Action", "Horror"],
    )

    assert result["matching_genres"] == ["Action"]
    assert "Action" in result["explanation"]


def test_explanation_without_matching_genres():
    recommender = GroupMovieRecommender(None)

    result = recommender.explain_movie(
        "Action|Comedy",
        ["Horror"],
    )

    assert result["matching_genres"] == []
    assert result["explanation"]
