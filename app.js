const labels = {article: "随笔", photo: "照片", video: "视频"};
const byId = (id) => document.getElementById(id);
const search = byId("search");
const date = byId("view-date");
const scope = byId("notes")?.dataset.scope;

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

// 从随网站发布的公开快照读取内容，筛选规则与原站一致。
function api(path) {
  const {pathname, searchParams} = new URL(path, "https://notebook.invalid");
  const {posts, messages, promo, links} = notebookData;
  const day = searchParams.get("day") || "";
  if (pathname === "/api/posts") {
    const title = (searchParams.get("q") || "").trim().toLowerCase();
    const kind = searchParams.get("kind");
    return {posts: posts.filter(post => post.title.toLowerCase().includes(title)
      && (!day || post.date === day) && (!kind || post.kind === kind))};
  }
  if (pathname === "/api/latest") {
    const today = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const cutoff = day || today;
    const available = posts.filter(post => post.date <= cutoff);
    const latest = Object.keys(labels)
      .map(kind => available.find(post => post.kind === kind)).filter(Boolean);
    return {day: cutoff, posts: latest};
  }
  if (pathname === "/api/post") {
    const post = posts.find(entry => entry.id === searchParams.get("id"));
    if (!post) throw new Error("没有找到这条作品。");
    return post;
  }
  if (pathname === "/api/messages") return {messages};
  if (pathname === "/site.json") return {promo, links};
  throw new Error("内容不存在。");
}

function detailLink(post, text, className) {
  const link = element("a", text, className);
  link.href = "entry.html?id=" + encodeURIComponent(post.id);
  return link;
}

function showDetail(post) {
  byId("detail-meta").textContent = labels[post.kind] + " · " + post.date;
  byId("detail-title").textContent = post.title;
  const back = document.querySelector(".entry-back");
  if (post.kind === "article") {
    back.href = "articles.html";
    back.textContent = "返回随笔";
  } else {
    back.href = "gallery.html";
    back.textContent = "返回影像";
  }
  const body = byId("detail-body");
  body.replaceChildren();
  if (post.kind === "video") {
    const player = element("video");
    player.controls = true;
    player.playsInline = true;
    player.src = post.media;
    if (post.cover) player.poster = post.cover;
    player.preload = "metadata";
    body.append(player);
  } else if (post.kind === "photo") {
    const image = element("img");
    image.src = post.media;
    image.alt = post.alt;
    const zoom = element("button", undefined, "entry-photo");
    zoom.type = "button";
    zoom.setAttribute("aria-label", "放大查看照片");
    zoom.append(image, element("span", "放大查看"));
    const dialog = byId("photo-view");
    const original = byId("photo-original");
    byId("close-photo").addEventListener("click", () => dialog.close());
    zoom.addEventListener("click", () => {
      const large = byId("photo-large");
      large.src = image.src;
      large.alt = image.alt;
      original.href = image.src;
      dialog.showModal();
    });
    body.append(zoom);
  }
  for (const paragraph of post.body) body.append(element("p", paragraph));
  document.title = post.title + " · 炜炜的随笔本";
  byId("detail-error").hidden = true;
  byId("entry-content").hidden = false;
}

async function loadDetail() {
  try {
    const id = new URLSearchParams(location.search).get("id") || "";
    showDetail(await api("/api/post?id=" + encodeURIComponent(id)));
  } catch {
    byId("detail-error").textContent = "没有找到这条作品。";
  }
}

function inCurrentSection(post) {
  if (scope === "media") return post.kind === "photo" || post.kind === "video";
  if (scope === "article") return post.kind === "article";
  return true;
}

function renderPost(post) {
  const article = element("article", undefined, "post");
  if (post.cover) {
    const image = element("img");
    image.src = post.cover;
    image.alt = post.alt;
    image.loading = "lazy";
    article.append(image);
  } else if (post.kind === "video") {
    const preview = detailLink(post, "视频", "video-preview");
    preview.setAttribute("aria-label", "预览视频");
    article.append(preview);
  }
  const body = element("div", undefined, "post-body");
  body.append(element("p", labels[post.kind] + " · " + post.date, "meta"));
  const title = element("h3");
  title.append(detailLink(post, post.title));
  const action = {article: "阅读全文", photo: "查看图片", video: "播放视频"}[post.kind];
  body.append(title, element("p", post.summary), detailLink(post, action, "read"));
  article.append(body);
  return article;
}

let searchRequest = 0;
async function loadPosts() {
  const id = ++searchRequest;
  const query = new URLSearchParams(new FormData(search));
  const filtering = [...query.values()].some(value => value.trim());
  if (scope === "article") query.set("kind", "article");
  const status = byId("results-status");
  delete status.dataset.empty;
  status.textContent = "正在查询…";
  try {
    const data = await api("/api/posts?" + query);
    if (id !== searchRequest) return;
    const visible = data.posts.filter(inCurrentSection);
    byId("post-list").replaceChildren(...visible.map(renderPost));
    if (visible.length) {
      status.textContent = "共 " + visible.length + " 条内容";
    } else {
      status.dataset.empty = "";
      status.textContent = filtering
        ? "没有符合条件的内容。" : "暂无发布内容。";
    }
  } catch {
    if (id === searchRequest) status.textContent = "内容暂时无法加载，请重试。";
  }
}

let latestRequest = 0;
async function loadLatest() {
  const id = ++latestRequest;
  const container = byId("latest");
  try {
    const data = await api("/api/latest?day=" + encodeURIComponent(date.value));
    if (id !== latestRequest) return;
    date.value = data.day;
    container.replaceChildren();
    const visible = data.posts.filter(inCurrentSection);
    for (const post of visible) {
      container.append(detailLink(post, labels[post.kind] + " · " + post.title));
    }
    if (!visible.length) container.textContent = "截至这一天暂无发布内容。";
  } catch {
    if (id === latestRequest) container.textContent = "暂时无法读取更新。";
  }
}

async function loadMessages() {
  const container = byId("messages");
  try {
    const data = await api("/api/messages");
    container.replaceChildren();
    for (const item of data.messages) {
      const row = element("article", undefined, "message");
      const clock = element("time", new Date(item.created_at).toLocaleString("zh-CN"));
      clock.dateTime = item.created_at;
      row.append(element("strong", item.name), clock, element("p", item.body));
      container.append(row);
    }
    if (!data.messages.length) container.textContent = "还没有留言。";
  } catch {
    container.textContent = "留言暂时无法读取。";
  }
}

function externalUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

async function loadExtras() {
  try {
    const {promo, links} = await api("/site.json");
    if (promo && /^\/assets\/[\w.-]+\.(jpe?g|png|webp|webm|mp4)$/i.test(promo.media)) {
      const box = byId("promo");
      const video = /\.(webm|mp4)$/i.test(promo.media);
      const media = element(video ? "video" : "img");
      media.src = promo.media.slice(1);
      if (video) {
        media.controls = true;
        media.preload = "metadata";
      } else {
        media.alt = promo.alt || "";
        media.loading = "lazy";
      }
      const href = !video && externalUrl(promo.url);
      if (href) {
        const preview = element("a", undefined, "promo-preview");
        preview.href = href;
        preview.target = "_blank";
        preview.rel = "noopener noreferrer";
        preview.setAttribute("aria-label", "访问" + (promo.summary || promo.title));
        preview.append(media);
        box.prepend(preview);
      } else {
        box.prepend(media);
      }
      byId("promo-title").textContent = promo.title;
      byId("promo-summary").textContent = promo.summary || "";
      box.hidden = false;
    }
    for (const {label, url} of links) {
      const href = externalUrl(url);
      if (!href || !label) continue;
      const link = element("a", label);
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      byId("links").append(link);
      byId("links").hidden = false;
    }
  } catch {
    // 推荐内容不可用时，首页其余栏目仍可浏览。
  }
}

function setupCottage() {
  const button = byId("cottage");
  const canvas = button.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const windowPanes = [[220, 137], [232, 137], [220, 149], [232, 149]];
  const fireflies = [[87, 184], [110, 206], [151, 167], [183, 215], [253, 195], [290, 209], [336, 180], [353, 219]];
  let frame;

  function draw(lit, time = 0) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!lit) return;

    ctx.fillStyle = "#ffc65d22";
    ctx.fillRect(209, 126, 43, 42);
    ctx.fillStyle = "#ffd76c28";
    ctx.fillRect(213, 130, 35, 34);
    for (const [x, y] of windowPanes) {
      ctx.fillStyle = "#e99e44";
      ctx.fillRect(x, y, 9, 10);
      ctx.fillStyle = "#ffe28b";
      ctx.fillRect(x + 1, y, 7, 8);
      ctx.fillStyle = "#fff0b1";
      ctx.fillRect(x + 2, y + 1, 5, 2);
    }

    fireflies.forEach(([x, y], index) => {
      const phase = index * 1.35 + time * .004;
      const px = x + Math.round(Math.sin(phase) * 5);
      const py = y - Math.round(Math.cos(phase) * 4);
      ctx.fillStyle = "#f4ca5560";
      ctx.fillRect(px - 1, py - 1, 4, 4);
      ctx.fillStyle = Math.sin(phase) > 0 ? "#fff6be" : "#edc86c";
      ctx.fillRect(px, py, 2, 2);
    });
  }

  button.addEventListener("click", () => {
    const lit = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(lit));
    cancelAnimationFrame(frame);
    draw(lit);
    if (!lit || reducedMotion.matches) return;

    const start = performance.now();
    function pulse(now) {
      const elapsed = Math.min(1450, now - start);
      if (reducedMotion.matches) {
        draw(true);
        return;
      }
      draw(true, elapsed);
      if (elapsed < 1450) frame = requestAnimationFrame(pulse);
    }
    frame = requestAnimationFrame(pulse);
  });
}

function setupScrollScenery() {
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const scenery = document.body.style;
  let frame = 0;

  function draw() {
    frame = 0;
    if (preference.matches) return;
    const distance = document.documentElement.scrollHeight - window.innerHeight;
    const progress = distance > 0 ? Math.max(0, Math.min(1, window.scrollY / distance)) : 0;
    scenery.setProperty("--scroll-progress", progress);
    scenery.setProperty("--scroll-sway", Math.sin(progress * Math.PI * 2));
  }

  function schedule() {
    if (!frame && !preference.matches) frame = requestAnimationFrame(draw);
  }

  window.addEventListener("scroll", schedule, {passive: true});
  window.addEventListener("resize", schedule);
  preference.addEventListener("change", () => {
    if (preference.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      scenery.removeProperty("--scroll-progress");
      scenery.removeProperty("--scroll-sway");
    } else {
      schedule();
    }
  });
  schedule();
}

function legacyDestination() {
  if (!byId("cottage")) return "";
  const hash = location.hash;
  if (hash.startsWith("#post-")) return "entry.html?id=" + encodeURIComponent(hash.slice(6));
  return {"#notes": "gallery.html", "#gallery": "gallery.html", "#guestbook": "guestbook.html"}[hash] || "";
}

const redirect = legacyDestination();
if (redirect) {
  location.replace(redirect);
} else {
  const path = location.pathname.endsWith("/") ? location.pathname + "index.html" : location.pathname;
  for (const link of document.querySelectorAll(".site-header a")) {
    if (link.pathname === path) link.setAttribute("aria-current", "page");
  }
  if (search) {
    if (scope === "media") search.elements.kind.querySelector('option[value="article"]').remove();
    if (scope === "article") {
      byId("kind-field").hidden = true;
      search.elements.kind.disabled = true;
    }
    search.addEventListener("submit", event => { event.preventDefault(); loadPosts(); });
    search.addEventListener("reset", () => setTimeout(loadPosts, 0));
    date.addEventListener("change", loadLatest);
    loadPosts();
    loadLatest();
  }
  if (byId("messages")) loadMessages();
  if (byId("links")) loadExtras();
  if (byId("cottage")) setupCottage();
  if (byId("entry-content")) loadDetail();
  setupScrollScenery();
}
