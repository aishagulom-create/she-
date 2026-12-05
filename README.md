# Compass — first-semester success system

Compass helps every first-year student get through the first semester: **belong**, **keep up**, and **stay motivated** — and lets the university notice who is struggling early enough to help.

## Run

```
node server.js
```

Open http://localhost:3000. No dependencies (Node 18+). Data is stored in `data/db.json`; delete it (or use *Settings → Reset demo data*) to regenerate the demo.

Opening `public/index.html` directly (or any static hosting) also works: the app switches to **demo mode** and keeps data in the browser.

## Demo accounts

| Role | Who | What to show |
|---|---|---|
| Student | Dildora I. / Shirin A. / Madina Z. | Journey, weekly check-in, planner with heavy-week warnings, Info hub, professor visit, crew |
| Mentor | any senior mentor | Amber alerts (48h), log contact, 14-day follow-up, attendance, questions → Info hub, week-12 one-to-ones |
| Coordinator | Dilfuza Aminova | Overview, red alerts (24h), SLA compliance, crews & matching, semester clock, rules |

## How the case problems are solved

| # | Problem | In Compass |
|---|---|---|
| 1 | Orientation is not enough | 16-week journey in 6 phases (Prepare, Arrive, Connect, Keep up, Stay the course, Finish strong) with steps per week |
| 2 | Information is scattered | Searchable Info hub; students ask their mentor; answered questions are added to the hub |
| 3 | Fear of professors | Weeks 3–5 guided office-hours visit, email template, option to bring the mentor |
| 4 | Workload | Planner with all deadlines, heavy-week warnings two weeks ahead, planning meetup (week 5), peer study groups |
| 5 | Not fitting in | Crews of 8–10 matched before classes (faculty, interests, commuters spread), weekly meetings, trained senior mentor |
| 6 | Problems noticed too late | 30-second weekly check-in + mentor notes + attendance + missed deadlines → green / amber / red |
| 7 | Nobody acts | Every alert has an owner and a deadline: mentor 48h (amber), coordinator 24h (red), 14-day review; SLA compliance tracked |
| 8 | Losing motivation | Week-12 one-to-ones, academic adviser for red students, senior stories, small events |

## Risk rules

| Signal | Points |
|---|---|
| Missed weekly check-in (per week, last 2) | +1 |
| Low belonging / low mood / falling behind (≤2 of 5) | +2 each |
| High stress (4 / 5) | +1 / +2 |
| Asked mentor to reach out | +2, at least amber |
| Doubting whether to continue | +3, red if belonging ≤ 2 |
| Belonging dropped ≥ 1.5 vs previous weeks | +1 |
| Mentor note: concern / serious concern | +2 / +4 |
| Missed crew meeting (per meeting, last 2) | +1 |
| Missed deadlines (last 4 weeks) | +1 each, max 3 |

0–2 green · 3–7 amber (mentor, 48h) · 8+ red (coordinator, 24h). Students never see their own label.

## Structure

```
server.js          zero-dependency HTTP server + JSON API (/api/state, /api/action)
public/core.js     domain logic shared by server and browser: risk engine, alerts, actions, crew matching, demo seed
public/app.js      single-page UI for students, mentors and the coordinator
public/styles.css
public/index.html
```

Privacy: each role receives only the data it may see (`viewFor` in `core.js`): students see their own data and crewmates' names; mentors see their crew; the coordinator sees everyone.
