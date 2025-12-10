(function () {
  const state = {
    boardId: null,
    userId: null,
    board: null,
    pollHandle: null,
    timerHandle: null,
  };

  // DOM elements
  const landingEl = document.getElementById("landing");
  const boardEl = document.getElementById("board");

  const createForm = document.getElementById("create-board-form");
  const joinForm = document.getElementById("join-board-form");

  const boardTitleEl = document.getElementById("board-title");
  const boardIdEl = document.getElementById("board-id");
  const roleBadgeEl = document.getElementById("board-role-badge");
  const userNameDisplayEl = document.getElementById("user-name-display");
  const participantsEl = document.getElementById("participants");

  const timerDisplayEl = document.getElementById("timer-display");
  const activeTopicTitleEl = document.getElementById("active-topic-title");
  const activeTopicDescEl = document.getElementById("active-topic-desc");
  const btnContinueEl = document.getElementById("btn-continue");
  const btnStopEl = document.getElementById("btn-stop");
  const btnApplyVotesEl = document.getElementById("btn-apply-votes");
  const voteSummaryEl = document.getElementById("vote-summary");

  const newTopicForm = document.getElementById("new-topic-form");
  const topicTitleInput = document.getElementById("topic-title");
  const topicDescInput = document.getElementById("topic-desc");

  const colToDiscuss = document.getElementById("col-to-discuss");
  const colDiscussing = document.getElementById("col-discussing");
  const colDiscussed = document.getElementById("col-discussed");

  const commentsListEl = document.getElementById("comments-list");
  const actionsListEl = document.getElementById("actions-list");
  const commentForm = document.getElementById("comment-form");
  const commentTextInput = document.getElementById("comment-text");
  const actionForm = document.getElementById("action-form");
  const actionTextInput = document.getElementById("action-text");
  const actionOwnerSelect = document.getElementById("action-owner");

  function getRole() {
    if (!state.board || !state.userId) return null;
    const user = state.board.users.find((u) => u.id === state.userId);
    return user ? user.role : null;
  }

  function getUserName() {
    if (!state.board || !state.userId) return "";
    const user = state.board.users.find((u) => u.id === state.userId);
    return user ? user.name : "";
  }

  function showBoard() {
    landingEl.classList.add("hidden");
    boardEl.classList.remove("hidden");
  }

  function showLanding() {
    boardEl.classList.add("hidden");
    landingEl.classList.remove("hidden");
  }

  async function api(path, options = {}) {
    const resp = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(errText || resp.statusText);
    }
    return resp.json();
  }

  async function createBoard(evt) {
    evt.preventDefault();
    const title = document.getElementById("create-title").value.trim();
    const name = document.getElementById("create-name").value.trim();
    const timebox = parseInt(
      document.getElementById("timebox-min").value,
      10
    );
    const extend = parseInt(document.getElementById("extend-min").value, 10);
    const votes = parseInt(
      document.getElementById("votes-per-user").value,
      10
    );

    const payload = {
      title,
      name,
      settings: {
        timebox_minutes: isNaN(timebox) ? 8 : timebox,
        extend_minutes: isNaN(extend) ? 5 : extend,
        votes_per_user: isNaN(votes) ? 3 : votes,
      },
    };

    try {
      const data = await api("/api/boards", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      state.boardId = data.board.id;
      state.userId = data.user_id;
      state.board = data.board;
      startPolling();
      showBoard();
      renderBoard();
    } catch (err) {
      alert("Error creating board:\n" + err.message);
    }
  }

  async function joinBoard(evt) {
    evt.preventDefault();
    const code = document.getElementById("join-code").value.trim().toUpperCase();
    const name = document.getElementById("join-name").value.trim();
    if (!code || !name) return;

    try {
      const data = await api(`/api/boards/${encodeURIComponent(code)}/join`, {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      state.boardId = data.board.id;
      state.userId = data.user_id;
      state.board = data.board;
      startPolling();
      showBoard();
      renderBoard();
    } catch (err) {
      alert("Error joining board:\n" + err.message);
    }
  }

  async function pollState() {
    if (!state.boardId || !state.userId) return;
    try {
      const data = await api(
        `/api/boards/${encodeURIComponent(
          state.boardId
        )}/state?user_id=${encodeURIComponent(state.userId)}`
      );
      state.board = data.board;
      renderBoard();
    } catch (err) {
      console.error("Polling error:", err);
    }
  }

  function startPolling() {
    if (state.pollHandle) clearInterval(state.pollHandle);
    state.pollHandle = setInterval(pollState, 2000);
    pollState();

    if (state.timerHandle) clearInterval(state.timerHandle);
    state.timerHandle = setInterval(updateTimerDisplay, 1000);
  }

  function computeRemainingSeconds() {
    const d = state.board?.discussion;
    if (!d || d.timer_status !== "running" || !d.timer_started_at) return 0;
    const started = Date.parse(d.timer_started_at);
    if (!started) return 0;
    const now = Date.now();
    const elapsed = Math.floor((now - started) / 1000);
    const remaining = d.timer_duration_sec - elapsed;
    return remaining > 0 ? remaining : 0;
  }

  function formatSeconds(sec) {
    const s = Math.max(0, sec | 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return (
      String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0")
    );
  }

  function updateTimerDisplay() {
    if (!state.board) {
      timerDisplayEl.textContent = "00:00";
      return;
    }
    const d = state.board.discussion;
    if (!d || d.timer_status === "stopped" || !d.timer_started_at) {
      timerDisplayEl.textContent = "00:00";
      return;
    }
    const remaining = computeRemainingSeconds();
    timerDisplayEl.textContent = formatSeconds(remaining);
  }

  function renderBoard() {
    if (!state.board) return;

    const role = getRole();
    const userName = getUserName();

    boardTitleEl.textContent = state.board.title;
    boardIdEl.textContent = state.board.id;
    if (role) {
      roleBadgeEl.textContent =
        role === "facilitator" ? "Facilitator" : "Participant";
      roleBadgeEl.classList.remove("hidden");
    } else {
      roleBadgeEl.classList.add("hidden");
      roleBadgeEl.textContent = "";
    }

    userNameDisplayEl.textContent = userName
      ? `You are: ${userName}`
      : "";

    // Participants list
    participantsEl.innerHTML = "";
    const ul = document.createElement("ul");
    ul.className = "participants-list";
    state.board.users.forEach((u) => {
      const li = document.createElement("li");
      li.textContent = `${u.name}${
        u.role === "facilitator" ? " (Facilitator)" : ""
      }`;
      ul.appendChild(li);
    });
    participantsEl.appendChild(ul);

    // Populate owner dropdown for actions
    actionOwnerSelect.innerHTML = "";
    const optNone = document.createElement("option");
    optNone.value = "";
    optNone.textContent = "(No owner)";
    actionOwnerSelect.appendChild(optNone);
    state.board.users.forEach((u) => {
      const opt = document.createElement("option");
      opt.value = u.id;
      opt.textContent = u.name;
      actionOwnerSelect.appendChild(opt);
    });

    // Columns
    renderColumn("to_discuss", colToDiscuss);
    renderColumn("discussing", colDiscussing);
    renderColumn("discussed", colDiscussed);

    renderActiveTopicDetails();
    updateTimerDisplay();
  }

  function renderColumn(status, containerEl) {
    containerEl.innerHTML = "";
    if (!state.board) return;
    // Sort by votes desc, then original order
    const topics = state.board.topics
      .filter((t) => t.status === status)
      .slice()
      .sort((a, b) => {
        if (status === "to_discuss") {
          if (b.vote_count !== a.vote_count) {
            return b.vote_count - a.vote_count;
          }
        }
        return a.order_index - b.order_index;
      });

    const role = getRole();

    topics.forEach((t) => {
      const card = document.createElement("div");
      card.className = "topic-card";

      const title = document.createElement("div");
      title.className = "topic-title";
      title.textContent = t.title;

      const meta = document.createElement("div");
      meta.className = "topic-meta";
      meta.textContent = `By ${t.author_name}`;

      const desc = document.createElement("div");
      desc.className = "topic-desc";
      desc.textContent = t.description || "";

      const footer = document.createElement("div");
      footer.className = "topic-footer";

      const votesInfo = document.createElement("span");
      votesInfo.className = "topic-votes";
      votesInfo.textContent = `Votes: ${t.vote_count}`;

      const actions = document.createElement("div");
      actions.className = "topic-actions";

      // Vote/unvote button
      const voteBtn = document.createElement("button");
      if (t.user_voted) {
        voteBtn.textContent = "Unvote";
        voteBtn.classList.add("secondary");
      } else {
        voteBtn.textContent = "Vote";
      }
      voteBtn.addEventListener("click", () => toggleVote(t));

      actions.appendChild(voteBtn);

      // Facilitator controls
      if (role === "facilitator") {
        if (status === "to_discuss") {
          const startBtn = document.createElement("button");
          startBtn.textContent = "Start discussion";
          startBtn.addEventListener("click", () =>
            startDiscussion(t)
          );
          actions.appendChild(startBtn);
        } else if (status === "discussing") {
          const markDoneBtn = document.createElement("button");
          markDoneBtn.textContent = "Mark discussed";
          markDoneBtn.addEventListener("click", () =>
            markDiscussed(t)
          );
          actions.appendChild(markDoneBtn);
        }
      }

      footer.appendChild(votesInfo);
      footer.appendChild(actions);

      card.appendChild(title);
      card.appendChild(meta);
      card.appendChild(desc);
      card.appendChild(footer);

      containerEl.appendChild(card);
    });
  }

  function getActiveTopic() {
    if (!state.board) return null;
    const activeId = state.board.discussion?.active_topic_id;
    if (!activeId) return null;
    return state.board.topics.find((t) => t.id === activeId) || null;
  }

  function renderActiveTopicDetails() {
    const active = getActiveTopic();
    const d = state.board.discussion;

    // Timer / buttons
    const role = getRole();
    if (role === "facilitator") {
      btnApplyVotesEl.classList.remove("hidden");
    } else {
      btnApplyVotesEl.classList.add("hidden");
    }

    if (!d || !d.continue_votes) {
      voteSummaryEl.textContent = "";
    } else {
      const votes = Object.values(d.continue_votes);
      const c = votes.filter((v) => v === "continue").length;
      const s = votes.filter((v) => v === "stop").length;
      if (votes.length > 0) {
        voteSummaryEl.textContent = `Votes — Continue: ${c}, Stop: ${s}`;
      } else {
        voteSummaryEl.textContent = "";
      }
    }

    if (!active) {
      activeTopicTitleEl.textContent = "No active topic";
      activeTopicDescEl.textContent = "";
      commentsListEl.innerHTML = "<p>No active topic.</p>";
      actionsListEl.innerHTML = "<p>No active topic.</p>";
      return;
    }

    activeTopicTitleEl.textContent = active.title;
    activeTopicDescEl.textContent = active.description || "";

    // Comments
    commentsListEl.innerHTML = "";
    if (!active.comments || active.comments.length === 0) {
      commentsListEl.innerHTML = "<p>No comments yet.</p>";
    } else {
      active.comments.forEach((c) => {
        const item = document.createElement("div");
        item.className = "comment-item";
        const header = document.createElement("div");
        header.className = "comment-header";
        header.textContent = `${c.author_name} – ${new Date(
          c.created_at
        ).toLocaleTimeString()}`;
        const body = document.createElement("div");
        body.className = "comment-body";
        body.textContent = c.text;
        item.appendChild(header);
        item.appendChild(body);
        commentsListEl.appendChild(item);
      });
    }

    // Actions
    actionsListEl.innerHTML = "";
    if (!active.actions || active.actions.length === 0) {
      actionsListEl.innerHTML = "<p>No action items yet.</p>";
    } else {
      active.actions.forEach((a) => {
        const item = document.createElement("div");
        item.className = "action-item";
        const owner = a.owner_name ? ` (Owner: ${a.owner_name})` : "";
        item.textContent = `• ${a.description}${owner}`;
        actionsListEl.appendChild(item);
      });
    }
  }

  async function toggleVote(topic) {
    if (!state.boardId || !state.userId) return;
    const action = topic.user_voted ? "remove" : "add";

    try {
      const data = await api(
        `/api/boards/${encodeURIComponent(
          state.boardId
        )}/topics/${encodeURIComponent(topic.id)}/vote`,
        {
          method: "POST",
          body: JSON.stringify({
            user_id: state.userId,
            action,
          }),
        }
      );
      state.board = data.board;
      renderBoard();
    } catch (err) {
      alert("Voting error:\n" + err.message);
    }
  }

  async function startDiscussion(topic) {
    if (!state.boardId || !state.userId) return;
    try {
      const data = await api(
        `/api/boards/${encodeURIComponent(
          state.boardId
        )}/discussion/start`,
        {
          method: "POST",
          body: JSON.stringify({
            user_id: state.userId,
            topic_id: topic.id,
          }),
        }
      );
      state.board = data.board;
      renderBoard();
    } catch (err) {
      alert("Error starting discussion:\n" + err.message);
    }
  }

  async function markDiscussed(topic) {
    if (!state.boardId || !state.userId) return;
    try {
      const data = await api(
        `/api/boards/${encodeURIComponent(
          state.boardId
        )}/topics/${encodeURIComponent(topic.id)}/status`,
        {
          method: "POST",
          body: JSON.stringify({
            user_id: state.userId,
            status: "discussed",
          }),
        }
      );
      state.board = data.board;
      renderBoard();
    } catch (err) {
      alert("Error updating topic status:\n" + err.message);
    }
  }

  async function submitNewTopic(evt) {
  evt.preventDefault();
  if (!state.boardId || !state.userId) return;

  const title = topicTitleInput.value.trim();
  const description = topicDescInput.value.trim();
  if (!title) return;

  try {
    const data = await api(
      `/api/boards/${encodeURIComponent(state.boardId)}/topics`,
      {
        method: "POST",
        body: JSON.stringify({
          user_id: state.userId,
          title,
          description,
        }),
      }
    );
    state.board = data.board;
    topicTitleInput.value = "";
    topicDescInput.value = "";
    renderBoard();
  } catch (err) {
    alert("Error adding topic:\n" + err.message);
  }
}


  async function voteContinue(choice) {
    if (!state.boardId || !state.userId) return;
    try {
      const data = await api(
        `/api/boards/${encodeURIComponent(
          state.boardId
        )}/discussion/continue-vote`,
        {
          method: "POST",
          body: JSON.stringify({
            user_id: state.userId,
            choice,
          }),
        }
      );
      state.board = data.board;
      renderBoard();
    } catch (err) {
      alert("Error submitting continue/stop vote:\n" + err.message);
    }
  }

  async function applyVotes() {
    if (!state.boardId || !state.userId) return;
    try {
      const data = await api(
        `/api/boards/${encodeURIComponent(
          state.boardId
        )}/discussion/apply-votes`,
        {
          method: "POST",
          body: JSON.stringify({
            user_id: state.userId,
          }),
        }
      );
      state.board = data.board;
      renderBoard();
    } catch (err) {
      alert("Error applying votes:\n" + err.message);
    }
  }

  async function submitComment(evt) {
    evt.preventDefault();
    const active = getActiveTopic();
    if (!active || !state.boardId || !state.userId) return;
    const text = commentTextInput.value.trim();
    if (!text) return;

    try {
      const data = await api(
        `/api/boards/${encodeURIComponent(
          state.boardId
        )}/topics/${encodeURIComponent(active.id)}/comments`,
        {
          method: "POST",
          body: JSON.stringify({
            user_id: state.userId,
            text,
          }),
        }
      );
      state.board = data.board;
      commentTextInput.value = "";
      renderBoard();
    } catch (err) {
      alert("Error adding comment:\n" + err.message);
    }
  }

  async function submitAction(evt) {
    evt.preventDefault();
    const active = getActiveTopic();
    if (!active || !state.boardId || !state.userId) return;
    const description = actionTextInput.value.trim();
    const ownerId = actionOwnerSelect.value || null;
    if (!description) return;

    try {
      const data = await api(
        `/api/boards/${encodeURIComponent(
          state.boardId
        )}/topics/${encodeURIComponent(active.id)}/actions`,
        {
          method: "POST",
          body: JSON.stringify({
            user_id: state.userId,
            description,
            owner_id: ownerId,
          }),
        }
      );
      state.board = data.board;
      actionTextInput.value = "";
      renderBoard();
    } catch (err) {
      alert("Error adding action item:\n" + err.message);
    }
  }

  // Event wiring
  createForm.addEventListener("submit", createBoard);
  joinForm.addEventListener("submit", joinBoard);
  newTopicForm.addEventListener("submit", submitNewTopic);
  btnContinueEl.addEventListener("click", () => voteContinue("continue"));
  btnStopEl.addEventListener("click", () => voteContinue("stop"));
  btnApplyVotesEl.addEventListener("click", applyVotes);
  commentForm.addEventListener("submit", submitComment);
  actionForm.addEventListener("submit", submitAction);

  // Initial screen
  showLanding();
})();

