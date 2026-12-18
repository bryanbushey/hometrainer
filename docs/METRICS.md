# How Hometrainer computes its numbers

Every number on the dashboard comes from your own Strava data and the thresholds in **Settings**. This page lists each metric, the formula, what it needs, and where it can mislead you. The code is in `packages/metrics/src`, with tests in `packages/metrics/test`.

Units inside the engine: metres, seconds, m/s, watts, beats per minute. Days are your **local** calendar days, taken from Strava's `start_date_local`.

## Thresholds and fallbacks

| Threshold | Where it comes from | If missing |
|---|---|---|
| FTP (W) | Settings, else your Strava profile FTP | Power-based load is skipped |
| Max HR | Settings | Highest plausible max HR in your history (120 to 225 bpm), else 190 |
| Resting HR | Settings | 60 bpm |
| LTHR | Settings | 90% of max HR |
| Threshold run pace | Settings | Pace-based load and pace zones are skipped |
| Swim CSS | Settings | Swim pace load is skipped |

Guessed values make HR-based numbers less accurate. Set real ones in Settings, then the app recomputes your whole history.

## Training load (per activity)

Load uses the Training Stress Score scale: **100 = one hour at your threshold**. The app tries these methods in order and records which one it used (`loadMethod`):

1. **power** (rides with power and an FTP). Normalized Power (NP) is the 4th-power mean of the 30-second rolling average power. Intensity Factor IF = NP / FTP. Load = hours x IF² x 100. Without a power stream it uses Strava's weighted average watts.
2. **hr** (any activity with heart rate). Banister TRIMP: for each sample, minutes x HRR x 0.64 x e^(1.92 x HRR), where HRR = (HR - resting) / (max - resting). The total is scaled so that one hour at LTHR = 100 (this is "hrTSS"). Without an HR stream it uses the average HR for the whole moving time.
3. **pace** (runs with a threshold pace). Normalized graded speed: speed from the stream adjusted for gradient with the Minetti (2002) energy cost curve, then 30-second 4th-power normalised. IF = graded speed / threshold speed. Load = hours x IF² x 100 ("rTSS").
4. **css** (swims with a CSS). IF = average speed / CSS speed. Load = hours x IF³ x 100 ("sTSS").
5. **suffer_score**: Strava's Relative Effort, used as-is. It is on a roughly similar scale but not the same model.
6. **estimate**: hours x typical IF² x 100, with typical IF run 0.75, ride 0.65, swim 0.70, strength 0.60, other 0.50.

Limits: samples more than 10 seconds apart are treated as pauses and count for at most 10 seconds; samples Strava marks as not moving are ignored. IF is capped at 1.5 to stop bad sensor data from creating huge loads. The HR model uses the male TRIMP coefficient (1.92) for everyone.

## Fitness, fatigue and form (CTL, ATL, TSB)

Daily load is the sum of the day's activity loads. Then, for each day:

- **Fitness (CTL)** = yesterday's CTL + (today's load - yesterday's CTL) / 42
- **Fatigue (ATL)** = yesterday's ATL + (today's load - yesterday's ATL) / 7
- **Form (TSB)** = yesterday's CTL - yesterday's ATL (your form going into the day)

This is the exponentially weighted form of the Banister impulse-response model used by TrainingPeaks and intervals.icu. The series starts at zero on your first activity, so the first six weeks of history underestimate fitness.

**Ramp rate** = CTL today - CTL 7 days ago (fitness points per week). Above about 6 to 8 per week raises injury and illness risk for most people.

## Readiness (0 to 100)

Strava has no HRV, sleep or resting HR, so readiness is **estimated from training load only**. The card always says so. For the morning of a day (that day's training is not counted):

| Part | Rule |
|---|---|
| Start | 70 + 1.5 x TSB, kept between 5 and 95 |
| Ramp | -2.5 per CTL point per week above 6 (at most -20) |
| Monotony | -8 if Foster monotony over the last 7 days is above 2.0, -3 if above 1.5 |
| Recency | -8 if your last hard session was yesterday, -3 if it was two days ago |

The result is kept between 1 and 99. A **hard session** has IF >= 0.85, or load >= the larger of 100 and 1.5 x CTL. **Foster monotony** = mean daily load / standard deviation of daily load over 7 days; **strain** = weekly load x monotony.

Labels and headlines:

| Label | When | Headline |
|---|---|---|
| detraining | CTL down 25%+ over 28 days, or no activity for over 10 days | Fitness is slipping. |
| fresh | score >= 75 | You are fresh. |
| on track | score >= 55 | Recovery is on track. |
| tired | score >= 35 | Fatigue is building. |
| overreaching | below 35 | Time to back off. |

A 1 to 3 week taper drops CTL by less than 25%, so it reads as fresh, not detraining. The factor rows on the card are form, fitness ramp, acute:chronic load ratio (ATL / CTL; 0.8 to 1.3 is the usual sweet spot, above 1.5 is a spike), monotony, and days since the last hard session.

Limits: this says nothing about sleep, illness, life stress or how you feel. Treat it as a training-load sanity check.

## Weekly volume, sport mix and streak

- **Weekly summaries** run Monday to Sunday and give count, distance, moving time and load, in total and per sport group (run, ride, swim, strength, other).
- **Sport mix** (the donut) is each group's share of total training load in the period (default 28 days). If no load is known it uses share of time.
- **Streak** is the number of consecutive days with at least one activity, ending today. A day with no activity yet does not break the streak until it is over.

## Zones

Zone time adds up the seconds each stream sample spends in each zone (zeros and pauses skipped).

- **Heart rate**: your Strava heart-rate zones if Strava has them. Otherwise 5 zones from LTHR: below 85%, 85 to 90%, 90 to 95%, 95 to 100%, and 100%+.
- **Power** (rides): your Strava power zones, else Coggan's 7 zones at 55, 75, 90, 105, 120 and 150% of FTP.
- **Pace** (runs): 5 zones of speed relative to threshold speed: below 78%, 78 to 88%, 88 to 95%, 95 to 102%, and 102%+. This is an approximation of common pace zone systems.

## Records, VO2 max and race predictions

- **Records** are your fastest Strava best efforts per distance (400 m to 50 km), ranked 1 to 3.
- **Estimated VO2 max** is Jack Daniels' VDOT from your strongest effort of at least 1,500 m in the last 120 days (all history if none):
  VO2 = -4.60 + 0.182258 v + 0.000104 v² (v in m/min), divided by
  %max = 0.8 + 0.1894393 e^(-0.012778 t) + 0.2989558 e^(-0.1932605 t) (t in minutes).
  A 19:57 5k gives about 50. Best efforts are fastest segments inside runs, not races, so this is usually an underestimate.
- **Race predictions** (5k, 10k, half, marathon) use Riegel's formula from that same effort: T2 = T1 x (D2 / D1)^1.06. Marathon predictions from short efforts are optimistic unless you have the long-run training for it.

## Efficiency and decoupling

- **Efficiency factor (EF)**: output per heartbeat. Rides: NP / average HR. Runs: normalized graded speed in metres per minute / average HR. The weekly trend averages steady sessions only (20+ minutes, with HR, IF below 0.85). Rising EF at the same effort means your aerobic fitness is improving. Heat, fatigue and caffeine move it too.
- **Aerobic decoupling**: EF of the first half of a session vs the second half, as a percentage drop. Under 5% on a long steady session is usually read as good aerobic endurance. Needs at least 20 minutes of HR plus pace or power data.

## API

| Route | Returns |
|---|---|
| `GET /api/dashboard/today?date` | `TodayView` |
| `GET /api/insights/load?from&to` | `DailyLoad[]` (default last 180 days) |
| `GET /api/insights/readiness?date` | `Readiness` |
| `GET /api/insights/weekly?weeks=12&to` | `WeeklySummary[]`, oldest first |
| `GET /api/insights/mix?days=28` | `LoadMixSlice[]` (sport group, load, time, count, pct) |
| `GET /api/insights/zones?from&to&kind` | `ZoneDistribution` (default heartrate, last 28 days); 409 if a needed threshold is missing |
| `GET /api/insights/records?top=1` | `BestEffort[]` |
| `GET /api/insights/predictions` | `RacePrediction[]` |
| `GET /api/insights/vo2max` | `{ vo2max, basedOn }`, or 204 when there are no efforts |
| `GET /api/insights/efficiency?sport=run&weeks=12` | `{ weekStart, efficiencyFactor }[]` |
| `GET /api/insights/activities/:id` | load, IF, load method, EF, decoupling and zone times for one activity |
| `POST /api/insights/recompute` | recomputes everything (use after changing thresholds) |

`LoadMixSlice`, `Vo2maxEstimate` and the activity breakdown are typed in `@hometrainer/metrics`.
