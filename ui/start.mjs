// Time out only the initial read, never replay a mutation.
export async function readPanel(bridge, ms = 9000, progress = () => {}) {
  let active = true;
  let timer,
    stage = "connecting to the Forge bridge";
  try {
    return await Promise.race([
      (async () => {
        const { view, invoke } = await bridge();
        if (!active) return;
        stage = "getting Jira issue context";
        progress("Waiting for Jira issue details…");
        const ctx = await view.getContext();
        if (!active) return;
        const issue = ctx.extension?.issue?.key;
        if (!issue) throw Error("Open Prism from a Jira issue.");
        stage = "reading Jira permissions and the saved board";
        progress("Checking Jira access and loading the saved board…");
        const data = await invoke("board", { type: "read" });
        if (data?.loadError) throw Error(data.loadError);
        return { issue, data };
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              Error(
                "Timed out while " +
                  stage +
                  ". Check your Jira session and retry.",
              ),
            ),
          ms,
        );
      }),
    ]);
  } finally {
    active = false;
    clearTimeout(timer);
  }
}
export async function startPanel(
  ready,
  bridge = () => import("@forge/bridge"),
  doc = document,
) {
  const main = doc.querySelector("main");
  const card =
    doc.getElementById?.("prismBoot") || doc.createElement("section");
  card.className = "loadCard";
  main.before(card);
  main.hidden = true;
  card.setAttribute("role", "status");
  const show = (title, message, button, click) => {
    const heading = doc.createElement("h2"),
      body = doc.createElement("p");
    heading.textContent = title;
    body.textContent = message;
    card.replaceChildren(heading, body);
    if (button) {
      const b = doc.createElement("button");
      b.textContent = button;
      b.onclick = click;
      card.append(b);
    }
  };
  async function start() {
    show("Opening Prism", "Connecting to Forge…");
    try {
      const { issue, data } = await readPanel(bridge, 9000, (message) =>
        show("Opening Prism", message),
      );
      if (data.parentKey) {
        const key = data.parentKey;
        show(
          "Parent review · " + key,
          data.hasBoard
            ? "Record your discipline review on the parent board. Completing this subtask does not sign off the design."
            : "No board saved yet. Import the board on the parent issue.",
          "Open " + key,
          async () => {
            try {
              const { router } = await bridge();
              await router.navigate("/browse/" + encodeURIComponent(key));
            } catch {
              show(
                "Open the parent in Jira",
                "Search for " + key + " in Jira.",
              );
            }
          },
        );
        return;
      }
      if (!data?.bom)
        throw Error("Prism returned no board. Check the app installation.");
      main.hidden = false;
      ready(issue, data);
      card.remove();
    } catch (e) {
      main.hidden = true;
      show(
        "Couldn’t open Prism",
        e?.message || "Check Jira access and try again.",
        "Retry",
        start,
      );
    }
  }
  await start();
}
