(() => {
  const projectUrl = "https://snvdvroxhnaoiasxxlyq.supabase.co";
  const publishableKey = "sb_publishable_DonuSdTlh0sO8ML0AHg9PA_g0Fh3E6N";
  if (!projectUrl || !publishableKey) return;

  const form = document.getElementById("comment-form");
  const submit = form.querySelector("button");
  const status = document.getElementById("comment-status");
  const list = document.getElementById("comments");
  const more = document.getElementById("comments-more");
  const endpoint = new URL("/rest/v1/guestbook_comments", projectUrl);
  const fields = "id,display_name,body,created_at";
  const pageSize = 20;
  const displayed = new Set();
  let before = null;

  function renderComment(comment) {
    displayed.add(comment.id);
    const item = document.createElement("li");
    const meta = document.createElement("div");
    meta.className = "guestbook-comment-meta";
    const name = document.createElement("strong");
    name.textContent = comment.display_name || "anonymous";
    const date = document.createElement("time");
    date.dateTime = comment.created_at;
    date.textContent = new Date(comment.created_at).toLocaleDateString();
    const body = document.createElement("p");
    body.textContent = comment.body;
    meta.append(name, date);
    item.append(meta, body);
    return item;
  }

  async function loadComments() {
    more.disabled = true;
    const url = new URL(endpoint);
    url.search = new URLSearchParams({
      select: fields, order: "id.desc", limit: String(pageSize + 1)
    });
    if (before !== null) url.searchParams.set("id", "lt." + before);
    try {
      const response = await fetch(url, { headers: { apikey: publishableKey } });
      if (!response.ok) throw new Error("Unable to load comments");
      const rows = await response.json();
      const visible = rows.slice(0, pageSize);
      list.append(...visible.filter(comment => !displayed.has(comment.id)).map(renderComment));
      if (visible.length) before = visible[visible.length - 1].id;
      more.hidden = rows.length <= pageSize;
      more.textContent = "load more comments";
      status.textContent = list.children.length ? "" : "No comments yet.";
    } catch {
      status.textContent = "Couldn’t load comments.";
      more.textContent = "retry loading comments";
      more.hidden = false;
    } finally {
      more.disabled = false;
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const data = new FormData(form);
    const displayName = data.get("name").trim();
    const body = data.get("body").trim();
    if (!body) {
      status.textContent = "Write a comment before posting.";
      form.elements.body.focus();
      return;
    }
    submit.disabled = true;
    status.textContent = "Posting comment…";
    try {
      const url = new URL(endpoint);
      url.searchParams.set("select", fields);
      const response = await fetch(url, {
        method: "POST",
        headers: {
          apikey: publishableKey,
          "Content-Type": "application/json",
          Prefer: "return=representation"
        },
        body: JSON.stringify({ display_name: displayName, body })
      });
      if (!response.ok) throw new Error("Unable to post comment");
      const [comment] = await response.json();
      list.prepend(renderComment(comment));
      form.reset();
      status.textContent = "Comment posted.";
    } catch {
      status.textContent = "Couldn’t post your comment. Try again.";
    } finally {
      submit.disabled = false;
    }
  });

  more.addEventListener("click", loadComments);
  status.textContent = "Loading comments…";
  loadComments().then(() => { submit.disabled = false; });
})();
