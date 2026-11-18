"""Week maths for birthdays and wedding anniversaries.

A week runs Monday to Sunday. A date matches a week when its month and day
fall on one of the week's seven days, so weeks that cross New Year work.
Someone born on 29 February is counted on 28 February in other years.
"""
import calendar
from datetime import date, timedelta


def week_monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def _anniversary_in_year(when: date, year: int) -> date:
    if when.month == 2 and when.day == 29 and not calendar.isleap(year):
        return date(year, 2, 28)
    return when.replace(year=year)


def occasion_in_week(when: date, monday: date) -> date | None:
    sunday = monday + timedelta(days=6)
    for year in {monday.year, sunday.year}:
        occasion = _anniversary_in_year(when, year)
        if monday <= occasion <= sunday:
            return occasion
    return None


def years_at(when: date, occasion: date) -> int:
    return occasion.year - when.year
