from flask import Flask, render_template, request, jsonify, abort
from uuid import uuid4
from datetime import datetime, timezone

app = Flask(__name__)

# In-memory storage: fine for a local 10-person tool
BOARDS = {}


def now_ts():
    return datetime.now(timezone.utc).isoformat()


def get_board_or_404(board_id):
    board = BOARDS.get(board_id)
    if not board:
        abort(404, description="Board not found")
    return board


def serialize_board(board, current_user_id=None):
    # Aggregate votes per topic
    topic_votes = {}
    user_votes = board.get("votes", {})
    for uid, topics in user_votes.items():
        for tid in topics:
            topic_votes[tid] = topic_votes.get(tid, 0) + 1

    topics = []
    for t in board["topics"]:
        t_copy = dict(t)
        tid = t_copy["id"]
        t_copy["vote_count"] = topic_votes.get(tid, 0)
        if current_user_id:
            t_copy["user_voted"] = tid in user_votes.get(current_user_id, [])
        else:
            t_copy["user_voted"] = False
        topics.append(t_copy)

    users = list(board["users"].values())

    return {
        "id": board["id"],
        "title": board["title"],
        "created_at": board["created_at"],
        "settings": board["settings"],
        "topics": topics,
        "users": users,
        "discussion": board["discussion"],
    }


@app.route("/")
def index():
    return render_template("index.html")


@app.post("/api/boards")
def create_board():
    data = request.get_json(force=True) or {}
    title = data.get("title") or "Lean Coffee"
    facilitator_name = data.get("name") or "Facilitator"
    settings = data.get("settings") or {}

    board_id = uuid4().hex[:6].upper()
    user_id = uuid4().hex

    board = {
        "id": board_id,
        "title": title,
        "created_at": now_ts(),
        "settings": {
            "timebox_minutes": int(settings.get("timebox_minutes", 8)),
            "extend_minutes": int(settings.get("extend_minutes", 5)),
            "votes_per_user": int(settings.get("votes_per_user", 3)),
        },
        "users": {
            user_id: {
                "id": user_id,
                "name": facilitator_name,
                "role": "facilitator",
                "joined_at": now_ts(),
            }
        },
        "topics": [],
        "votes": {},
        "discussion": {
            "active_topic_id": None,
            "timer_started_at": None,
            "timer_duration_sec": 0,
            "timer_status": "stopped",  # running / paused / stopped
            "continue_votes": {},      # user_id -> "continue" | "stop"
        },
    }

    BOARDS[board_id] = board

    return jsonify(
        {"board": serialize_board(board, current_user_id=user_id), "user_id": user_id}
    )


@app.post("/api/boards/<board_id>/join")
def join_board(board_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    name = data.get("name") or "Guest"

    user_id = uuid4().hex
    board["users"][user_id] = {
        "id": user_id,
        "name": name,
        "role": "participant",
        "joined_at": now_ts(),
    }

    return jsonify(
        {"board": serialize_board(board, current_user_id=user_id), "user_id": user_id}
    )


@app.get("/api/boards/<board_id>/state")
def board_state(board_id):
    board = get_board_or_404(board_id)
    user_id = request.args.get("user_id")
    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.post("/api/boards/<board_id>/topics")
def add_topic(board_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    user_id = data.get("user_id")
    title = data.get("title", "").strip()
    description = data.get("description", "").strip()

    if not user_id or user_id not in board["users"]:
        abort(400, description="Unknown user")
    if not title:
        abort(400, description="Title required")

    topic_id = uuid4().hex
    topic = {
        "id": topic_id,
        "board_id": board_id,
        "author_id": user_id,
        "author_name": board["users"][user_id]["name"],
        "title": title,
        "description": description,
        "status": "to_discuss",  # to_discuss | discussing | discussed
        "order_index": len(board["topics"]),
        "comments": [],
        "actions": [],
    }
    board["topics"].append(topic)

    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.post("/api/boards/<board_id>/topics/<topic_id>/status")
def update_topic_status(board_id, topic_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    user_id = data.get("user_id")
    status = data.get("status")

    if not user_id or user_id not in board["users"]:
        abort(400, description="Unknown user")

    user = board["users"][user_id]
    if user["role"] != "facilitator":
        abort(403, description="Only facilitator can change topic status")

    if status not in ("to_discuss", "discussing", "discussed"):
        abort(400, description="Invalid status")

    topic = next((t for t in board["topics"] if t["id"] == topic_id), None)
    if not topic:
        abort(404, description="Topic not found")

    topic["status"] = status

    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.post("/api/boards/<board_id>/topics/<topic_id>/vote")
def vote_topic(board_id, topic_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    user_id = data.get("user_id")
    action = data.get("action", "add")  # add | remove

    if not user_id or user_id not in board["users"]:
        abort(400, description="Unknown user")

    if not any(t["id"] == topic_id for t in board["topics"]):
        abort(404, description="Topic not found")

    votes_per_user = board["settings"]["votes_per_user"]
    user_votes = board["votes"].setdefault(user_id, [])

    if action == "add":
        if topic_id in user_votes:
            pass  # already voted
        else:
            if len(user_votes) >= votes_per_user:
                abort(400, description="Vote limit reached")
            user_votes.append(topic_id)
    elif action == "remove":
        if topic_id in user_votes:
            user_votes.remove(topic_id)
    else:
        abort(400, description="Invalid action")

    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.post("/api/boards/<board_id>/discussion/start")
def start_discussion(board_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    user_id = data.get("user_id")
    topic_id = data.get("topic_id")

    if not user_id or user_id not in board["users"]:
        abort(400, description="Unknown user")
    user = board["users"][user_id]
    if user["role"] != "facilitator":
        abort(403, description="Only facilitator can start discussion")

    topic = next((t for t in board["topics"] if t["id"] == topic_id), None)
    if not topic:
        abort(404, description="Topic not found")

    # Set all topics to not discussing
    for t in board["topics"]:
        if t["status"] == "discussing":
            t["status"] = "to_discuss"

    topic["status"] = "discussing"

    timebox_minutes = board["settings"]["timebox_minutes"]
    board["discussion"] = {
        "active_topic_id": topic_id,
        "timer_started_at": now_ts(),
        "timer_duration_sec": timebox_minutes * 60,
        "timer_status": "running",
        "continue_votes": {},
    }

    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.post("/api/boards/<board_id>/discussion/continue-vote")
def continue_vote(board_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    user_id = data.get("user_id")
    choice = data.get("choice")  # "continue" | "stop"

    if not user_id or user_id not in board["users"]:
        abort(400, description="Unknown user")
    if choice not in ("continue", "stop"):
        abort(400, description="Invalid choice")

    board["discussion"]["continue_votes"][user_id] = choice

    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.post("/api/boards/<board_id>/discussion/apply-votes")
def apply_continue_votes(board_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    user_id = data.get("user_id")

    if not user_id or user_id not in board["users"]:
        abort(400, description="Unknown user")
    user = board["users"][user_id]
    if user["role"] != "facilitator":
        abort(403, description="Only facilitator can apply votes")

    cv = board["discussion"]["continue_votes"]
    continue_count = sum(1 for c in cv.values() if c == "continue")
    stop_count = sum(1 for c in cv.values() if c == "stop")

    if continue_count > stop_count:
        # Extend timer
        extend_minutes = board["settings"]["extend_minutes"]
        board["discussion"]["timer_started_at"] = now_ts()
        board["discussion"]["timer_duration_sec"] = extend_minutes * 60
        board["discussion"]["timer_status"] = "running"
        board["discussion"]["continue_votes"] = {}
    else:
        # Stop and mark discussed
        active_topic_id = board["discussion"]["active_topic_id"]
        for t in board["topics"]:
            if t["id"] == active_topic_id:
                t["status"] = "discussed"
                break
        board["discussion"]["active_topic_id"] = None
        board["discussion"]["timer_started_at"] = None
        board["discussion"]["timer_duration_sec"] = 0
        board["discussion"]["timer_status"] = "stopped"
        board["discussion"]["continue_votes"] = {}

    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.post("/api/boards/<board_id>/topics/<topic_id>/comments")
def add_comment(board_id, topic_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    user_id = data.get("user_id")
    text = data.get("text", "").strip()

    if not user_id or user_id not in board["users"]:
        abort(400, description="Unknown user")
    if not text:
        abort(400, description="Text required")

    topic = next((t for t in board["topics"] if t["id"] == topic_id), None)
    if not topic:
        abort(404, description="Topic not found")

    comment = {
        "id": uuid4().hex,
        "author_id": user_id,
        "author_name": board["users"][user_id]["name"],
        "text": text,
        "created_at": now_ts(),
    }
    topic["comments"].append(comment)

    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.post("/api/boards/<board_id>/topics/<topic_id>/actions")
def add_action_item(board_id, topic_id):
    board = get_board_or_404(board_id)
    data = request.get_json(force=True) or {}
    user_id = data.get("user_id")
    description = data.get("description", "").strip()
    owner_id = data.get("owner_id")

    if not user_id or user_id not in board["users"]:
        abort(400, description="Unknown user")
    if not description:
        abort(400, description="Description required")

    topic = next((t for t in board["topics"] if t["id"] == topic_id), None)
    if not topic:
        abort(404, description="Topic not found")

    owner_name = None
    if owner_id and owner_id in board["users"]:
        owner_name = board["users"][owner_id]["name"]

    action_item = {
        "id": uuid4().hex,
        "description": description,
        "owner_id": owner_id,
        "owner_name": owner_name,
        "status": "open",
        "created_at": now_ts(),
    }
    topic["actions"].append(action_item)

    return jsonify({"board": serialize_board(board, current_user_id=user_id)})


@app.get("/api/boards/<board_id>/summary")
def board_summary(board_id):
    board = get_board_or_404(board_id)
    user_id = request.args.get("user_id")
    summary = {
        "title": board["title"],
        "created_at": board["created_at"],
        "settings": board["settings"],
        "topics": [],
    }
    for t in board["topics"]:
        summary["topics"].append(
            {
                "title": t["title"],
                "description": t["description"],
                "status": t["status"],
                "author_name": t["author_name"],
                "comments": t["comments"],
                "actions": t["actions"],
            }
        )

    return jsonify(
        {"summary": summary, "board": serialize_board(board, current_user_id=user_id)}
    )


if __name__ == "__main__":
    # For LAN access, change host to "0.0.0.0"
    app.run(debug=True)

