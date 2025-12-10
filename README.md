# Software Coffee!

![Software Coffee](media/GUI.png)

A small, locally hosted Lean Coffee web app for up to ~10 participants.

- No accounts, just a board code + display name

- Classic Lean Coffee flow:
  - Everyone proposes topics
  - Vote (dot voting) to prioritize
  - Timeboxed discussion with a shared timer
  - Quick "continue / stop" votes at the end of each timebox
  - Notes and action items per topic
- Built with:
  - Python 3 + Flask
  - Vanilla JS + fetch + simple polling (no websockets)
  - In-memory storage (per server run)

> ⚠️ This is **not** meant as a production system. It’s a simple local tool to run meetings
built with my GPT5.1 subscription.

---

 ### Installation

#### Prerequisites

- Python 3.9+ (uv recommended. Get it [here](https://docs.astral.sh/uv/getting-started/installation/))

---
#### Building
```bash
git clone https://github.com/temataro/software-coffee
cd software-coffee
uv venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate

# Install dependencies
uv pip install -r requirements.txt
```

2. Running the app

`uv run app.py`

By default it runs on:
http://127.0.0.1:5000

If you want others on your LAN to join:

```bash
uv run app.py  # then visit
# http://<your-local-IP>:5000
```

---
### Usage

Facilitator opens the app in a browser.

On the home screen:

[Facilitator] Fill “Create board” form (title + your name, optional timer settings).

Click Create Board.

Share the Board code (e.g. A1B2C3) with participants.

Participants:

Go to the same URL.

Use the “Join board” form (board code + name).

#### Meeting flow

Add topics

Everyone adds topics (title + optional description).

#### Voting

Each participant gets a fixed number of votes (configurable, default 3).

Click Vote / Unvote on topics.

#### Discussing

Facilitator clicks “Start discussion” on a topic.

Timer starts (visible to all).

Continue / Stop

When time is nearly up, participants vote Continue or Stop.

Facilitator clicks “Apply continue/stop votes”:

If Continue wins → timer is extended.

If Stop wins → topic is marked Discussed.

#### Notes & actions

During discussion, add:

* Comments (notes)

* Action items (with optional owner)

#### Summary

Click “Download” via API (or use /api/boards/<code>/summary) to export data as JSON for further processing.

---
### Tech overview

#### Server

Flask app with in-memory data structures

Board, topics, users, votes, discussion state

#### Client

Single-page-ish app rendered from index.html

Polls /api/boards/<id>/state every 2 seconds

Local timer display (based on server timestamp + duration)

If you want persistence, you can replace the in-memory BOARDS dict with a small SQLite/SQLAlchemy layer.

---
### API (brief)

POST /api/boards

Create board, returns { board, user_id }

POST /api/boards/<board_id>/join

Join board, returns { board, user_id }

GET /api/boards/<board_id>/state?user_id=...

Get current board state for polling

```
POST /api/boards/<board_id>/topics
POST /api/boards/<board_id>/topics/<topic_id>/vote
POST /api/boards/<board_id>/topics/<topic_id>/status
POST /api/boards/<board_id>/discussion/start
POST /api/boards/<board_id>/discussion/continue-vote
POST /api/boards/<board_id>/discussion/apply-votes
POST /api/boards/<board_id>/topics/<topic_id>/comments
POST /api/boards/<board_id>/topics/<topic_id>/actions
GET /api/boards/<board_id>/summary
```

See app.py for details.

---

_This one's for @Patater_
