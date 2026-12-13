(() => {
  const projectUrl = "https://snvdvroxhnaoiasxxlyq.supabase.co";
  const publishableKey = "sb_publishable_DonuSdTlh0sO8ML0AHg9PA_g0Fh3E6N";
  if (!projectUrl || !publishableKey) return;

  const form = document.getElementById("comment-form");
  const submit = form.querySelector("button");
  const status = document.getElementById("comment-status");
  const list = document.getElementById("comments");
  const more = document.getElementById("comments-more");
  const ownerPanel = document.getElementById("guestbook-owner");
  const ownerLabel = document.getElementById("guestbook-owner-label");
  const ownerForm = document.getElementById("guestbook-owner-form");
  const ownerStatus = document.getElementById("guestbook-owner-status");
  const signOut = document.getElementById("guestbook-owner-signout");
  const endpoint = new URL("/rest/v1/guestbook_comments", projectUrl);
  const ownerEndpoint = new URL("/rest/v1/guestbook_owner?select=user_id&limit=1", projectUrl);
  const loginEndpoint = new URL("/auth/v1/token?grant_type=password", projectUrl);
  const fields = "id,display_name,body,created_at";
  const pageSize = 20;
  const displayed = new Set();
  let before = null;
  let ownerToken = null;

  function authHeaders(token) {
    return { apikey: publishableKey, Authorization: "Bearer " + token };
  }

  function setOwnerToken(token) {
    ownerToken = token;
    ownerForm.hidden = Boolean(token);
    signOut.hidden = !token;
    ownerLabel.textContent = token ? "guestbook moderation" : "owner sign in";
    for (const button of list.querySelectorAll(".guestbook-delete")) button.hidden = !token;
  }

  async function deleteComment(comment, item, button) {
    if (!ownerToken || !window.confirm("Delete this guestbook comment?")) return;
    const token = ownerToken;
    button.disabled = true;
    try {
      const url = new URL(endpoint);
      url.searchParams.set("id", "eq." + comment.id);
      url.searchParams.set("select", "id");
      const response = await fetch(url, {
        method: "DELETE",
        headers: { ...authHeaders(token), Prefer: "return=representation" }
      });
      if (response.status === 401 && token === ownerToken) {
        setOwnerToken(null);
        ownerStatus.textContent = "Your session expired. Sign in again to delete comments.";
        return;
      }
      if (!response.ok) throw new Error("Delete failed");
      const deleted = await response.json();
      if (deleted.length !== 1 || deleted[0].id !== comment.id) throw new Error("Comment not deleted");
      item.remove();
      status.textContent = list.children.length ? "" : "No comments yet.";
      ownerStatus.textContent = "Comment deleted.";
    } catch {
      ownerStatus.textContent = "Couldn’t delete that comment.";
    } finally {
      button.disabled = false;
    }
  }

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
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "guestbook-delete";
    remove.textContent = "delete";
    remove.setAttribute("aria-label", "Delete comment by " + name.textContent);
    remove.hidden = !ownerToken;
    remove.addEventListener("click", () => deleteComment(comment, item, remove));
    item.append(remove);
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

  const trustedOrigin = location.protocol === "https:" ||
    location.hostname === "127.0.0.1" || location.hostname === "localhost";
  if (ownerPanel && trustedOrigin) {
    ownerPanel.hidden = false;
    ownerForm.addEventListener("submit", async event => {
      event.preventDefault();
      const button = ownerForm.querySelector("button");
      if (button.disabled) return;
      button.disabled = true;
      ownerStatus.textContent = "Signing in…";
      const credentials = new FormData(ownerForm);
      ownerForm.elements.password.value = "";
      try {
        const response = await fetch(loginEndpoint, {
          method: "POST",
          headers: { apikey: publishableKey, "Content-Type": "application/json" },
          body: JSON.stringify({ email: credentials.get("email").trim(), password: credentials.get("password") })
        });
        if (!response.ok) throw new Error("Sign-in failed");
        const { access_token: token } = await response.json();
        if (!token) throw new Error("Missing session");
        const access = await fetch(ownerEndpoint, { headers: authHeaders(token) });
        if (!access.ok) throw new Error("Owner lookup failed");
        const owners = await access.json();
        if (owners.length !== 1) {
          ownerStatus.textContent = "This account doesn’t have guestbook moderation access.";
          return;
        }
        ownerForm.reset();
        setOwnerToken(token);
        ownerStatus.textContent = "Signed in. You can delete comments now.";
      } catch {
        ownerStatus.textContent = "Couldn’t sign in. Check your email and password and try again.";
      } finally {
        button.disabled = false;
      }
    });
    signOut.addEventListener("click", () => {
      setOwnerToken(null);
      ownerStatus.textContent = "Signed out.";
    });
  }

  more.addEventListener("click", loadComments);
  status.textContent = "Loading comments…";
  loadComments().then(() => { submit.disabled = false; });
})();
