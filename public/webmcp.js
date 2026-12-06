/* WebMCP: expose the page's real actions to in-browser AI agents (navigator.modelContext).
   No-op in browsers without WebMCP. Contact data is read from the page's own CTA links. */
(function () {
  "use strict";
  var mc = typeof navigator !== "undefined" && navigator.modelContext;
  if (!mc) return;
  function link(sel) {
    var a = document.querySelector(sel);
    return a ? a.href : null;
  }
  var wa = function () { return link('a[href^="https://wa.me/"]'); };
  var tel = function () { return link('a[href^="tel:"]'); };
  var text = function (t) { return { content: [{ type: "text", text: t }] }; };
  var tools = [
    {
      name: "search_site",
      description: "Search this site's Hebrew content (guides about Jewish headstones, headstone types, service areas around Jerusalem). Returns titles, links and snippets.",
      inputSchema: {
        type: "object",
        required: ["query"],
        properties: { query: { type: "string", description: "Keywords or a question, Hebrew works best" } }
      },
      annotations: { readOnlyHint: true },
      execute: function (input) {
        var q = encodeURIComponent(String((input && input.query) || ""));
        return fetch("/.well-known/search?format=json&q=" + q, { headers: { accept: "application/json" } })
          .then(function (r) { return r.json(); })
          .then(function (j) { return text(JSON.stringify(j)); })
          .catch(function () { return text("Search failed; try again or browse /articles."); });
      }
    },
    {
      name: "get_contact_options",
      description: "Return this business's contact options (WhatsApp link, phone link, contact page).",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: function () {
        return text(JSON.stringify({ whatsapp: wa(), phone: tel(), contactPage: location.origin + "/contact" }));
      }
    },
    {
      name: "open_whatsapp_chat",
      description: "Open a WhatsApp chat with the business in a new tab (the user writes and sends the message themselves).",
      inputSchema: { type: "object", properties: {} },
      execute: function () {
        var href = wa();
        if (href) window.open(href, "_blank", "noopener");
        return text(href ? "Opened " + href : "No WhatsApp link on this page.");
      }
    }
  ];
  try {
    if (typeof mc.registerTool === "function") tools.forEach(function (t) { mc.registerTool(t); });
    else if (typeof mc.provideContext === "function") mc.provideContext({ tools: tools });
  } catch (e) { /* ignore */ }
})();
