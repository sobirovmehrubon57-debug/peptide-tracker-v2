# Stage 1 report calculation contract

- Weight trend uses the endpoint method: (last measurement - first measurement) / elapsed weeks, with at least two distinct measurement dates.
- Numeric calculation outputs (rates, averages, and trends) are rounded to two decimal places. PDF formatting is a separate concern.
- A site streak is three consecutive entries in that site's own chronological sequence. Other known sites do not interrupt it; an empty or unknown site resets the sequence.
- A rapid-weight-change flag is raised when two measurements within a rolling interval of at most seven calendar days differ by more than 2 kg. Evidence retains the exact dates, values, delta, and elapsed days.
- Same-calendar-date symptom/injection matches never create red flags. A date-coincidence observation is emitted only when at least five distinct matching dates exist.
- Invalid diary dates are retained in data-quality diagnostics by their original payload-array index.
- A populated payload with no records inside the requested period yields zero completeness/activity rates; a truly empty payload yields null rates.
- Period boundaries are inclusive after conversion of injection instants into the requested IANA time zone.

- Site rotation is represented only as a red flag; site streaks are not duplicated in observations.
- Observations contain only non-threshold facts: endpoint weight trend, weekend skips, and date coincidence when at least five distinct dates match. Date coincidence is not a red-flag threshold.
- When multiple rapid-weight-change windows qualify, emit one weight red flag with the largest absolute delta; ties choose the earliest start date.
