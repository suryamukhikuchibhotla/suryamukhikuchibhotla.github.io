/* Theme switch, the zoom from an island into its panel, and playback of the panel animations. */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------- theme ---------- */
  function storedTheme() {
    try { return localStorage.getItem("theme"); } catch (e) { return null; }
  }
  function setTheme(theme, save) {
    root.setAttribute("data-theme", theme);
    var buttons = document.querySelectorAll("[data-set-theme]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-pressed", buttons[i].getAttribute("data-set-theme") === theme ? "true" : "false");
    }
    if (save) {
      try { localStorage.setItem("theme", theme); } catch (e) {}
    }
  }
  setTheme(root.getAttribute("data-theme") === "dark" ? "dark" : "light", false);
  if (window.matchMedia) {
    var scheme = window.matchMedia("(prefers-color-scheme: dark)");
    var followSystem = function (e) { if (!storedTheme()) setTheme(e.matches ? "dark" : "light", false); };
    if (scheme.addEventListener) scheme.addEventListener("change", followSystem);
    else if (scheme.addListener) scheme.addListener(followSystem);
  }

  /* ---------- panel animations (SVG/SMIL) ---------- */
  function eachFigure(scope, fn) {
    var figures = scope.querySelectorAll("svg.fig");
    for (var i = 0; i < figures.length; i++) fn(figures[i]);
  }
  function setPauseLabel(button, paused) {
    button.setAttribute("data-paused", paused ? "true" : "false");
    button.textContent = paused ? "Play" : "Pause";
  }
  function pauseButtonOf(svg) {
    var figure = svg.closest("figure");
    return figure ? figure.querySelector("[data-pause]") : null;
  }
  function startFigures(scope) {
    eachFigure(scope, function (svg) {
      if (!svg.pauseAnimations) return;
      var button = pauseButtonOf(svg);
      try {
        if (reduce) {
          // the device asks for less motion: show the finished picture and let the visitor press Play
          svg.setCurrentTime(parseFloat(svg.getAttribute("data-end")) || 8);
          svg.pauseAnimations();
          if (button) {
            setPauseLabel(button, true);
            button.title = "Paused because this device is set to reduce motion";
          }
        } else {
          svg.setCurrentTime(0);
          svg.unpauseAnimations();
          if (button) setPauseLabel(button, false);
        }
      } catch (e) {}
    });
  }
  function stopFigures(scope) {
    eachFigure(scope, function (svg) {
      try { svg.pauseAnimations(); } catch (e) {}
    });
  }
  function togglePause(button) {
    var figure = button.closest("figure");
    var svg = figure && figure.querySelector("svg.fig");
    if (!svg || !svg.pauseAnimations) return;
    var paused = button.getAttribute("data-paused") === "true";
    if (paused) svg.unpauseAnimations(); else svg.pauseAnimations();
    setPauseLabel(button, !paused);
  }

  /* ---------- map and panels ---------- */
  var map = document.getElementById("atlas-map");
  var world = map ? map.querySelector(".world") : null;
  var panels = {};
  var found = document.querySelectorAll("section.panel[id]");
  for (var i = 0; i < found.length; i++) panels[found[i].id] = found[i];
  stopFigures(document);

  var ZOOM = 7.5, CENTER_X = 680, CENTER_Y = 363;
  var current = null;     // id of the open panel
  var fromMap = false;    // was the open panel reached from the map in this visit?
  var depth = 0;          // history entries added since leaving the map
  var lastIsland = null;
  var timer1 = 0, timer2 = 0;
  var outside = document.querySelectorAll(".site-header, main, .site-footer");

  function islandFor(id) {
    return map ? map.querySelector('.isl[href="#' + id + '"]') : null;
  }
  function instantly(fn) {
    if (!map) { fn(); return; }
    map.classList.add("instant");
    fn();
    map.getBoundingClientRect();
    map.classList.remove("instant");
  }
  function zoomTo(id) {
    var island = islandFor(id);
    if (!island || !world) return;
    var cx = parseFloat(island.getAttribute("data-cx"));
    var cy = parseFloat(island.getAttribute("data-cy"));
    world.style.transform = "translate(" + (CENTER_X - ZOOM * cx).toFixed(1) + "px, " + (CENTER_Y - ZOOM * cy).toFixed(1) + "px) scale(" + ZOOM + ")";
    var all = map.querySelectorAll(".isl");
    for (var k = 0; k < all.length; k++) all[k].classList.toggle("on", all[k] === island);
    map.classList.add("zoom");
  }
  function unzoom() {
    if (!world) return;
    world.style.transform = "";
    map.classList.remove("zoom");
  }
  function setInert(on) {
    for (var k = 0; k < outside.length; k++) {
      if (on) outside[k].setAttribute("inert", "");
      else outside[k].removeAttribute("inert");
    }
  }
  function reveal(id) {
    var panel = panels[id];
    panel.hidden = false;
    panel.classList.remove("is-out");
    panel.classList.add("is-in");
    panel.scrollTop = 0;
    root.classList.add("panel-open");
    setInert(true);
    startFigures(panel);
    var title = panel.querySelector("[data-panel-title]");
    if (title) title.focus({ preventScroll: true });
  }
  function open(id, animate) {
    clearTimeout(timer1);
    clearTimeout(timer2);
    if (current === id) return;
    if (current) {
      var previous = panels[current];
      stopFigures(previous);
      previous.hidden = true;
      previous.classList.remove("is-in", "is-out");
      current = id;
      instantly(function () { zoomTo(id); });
      reveal(id);
      return;
    }
    current = id;
    lastIsland = islandFor(id);
    if (animate && !reduce && map) {
      zoomTo(id);
      timer1 = setTimeout(function () { reveal(id); }, 640);
    } else {
      instantly(function () { zoomTo(id); });
      reveal(id);
    }
  }
  function close(animate) {
    clearTimeout(timer1);
    clearTimeout(timer2);
    if (!current) { instantly(unzoom); return; }
    var panel = panels[current];
    current = null;
    stopFigures(panel);
    var finish = function () {
      panel.hidden = true;
      panel.classList.remove("is-in", "is-out");
      root.classList.remove("panel-open");
      setInert(false);
      if (animate && !reduce) unzoom(); else instantly(unzoom);
      if (lastIsland) lastIsland.focus({ preventScroll: true });
    };
    if (animate && !reduce) {
      panel.classList.remove("is-in");
      panel.classList.add("is-out");
      timer1 = setTimeout(finish, 220);
    } else {
      finish();
    }
  }
  function panelFromHash() {
    var id = location.hash.slice(1);
    try { id = decodeURIComponent(id); } catch (e) {}
    return panels[id] ? id : null;
  }
  function backToMap() {
    if (fromMap && depth > 0) {
      history.go(-depth);
    } else {
      history.pushState(null, "", location.pathname + location.search);
      depth = 0;
      close(true);
    }
  }

  window.addEventListener("hashchange", function () {
    var id = panelFromHash();
    if (id) {
      if (!current) { fromMap = true; depth = 0; }
      depth += 1;
      open(id, true);
    } else {
      depth = 0;
      close(true);
    }
  });

  document.addEventListener("click", function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    var themeButton = target.closest("[data-set-theme]");
    if (themeButton) { setTheme(themeButton.getAttribute("data-set-theme"), true); return; }
    var pauseButton = target.closest("[data-pause]");
    if (pauseButton) { togglePause(pauseButton); return; }
    var back = target.closest("[data-close]");
    if (back && current) { e.preventDefault(); backToMap(); }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && current) {
      e.preventDefault();
      backToMap();
    }
  });

  var initial = panelFromHash();
  if (initial) {
    fromMap = false;
    depth = 1;
    open(initial, false);
  }
})();
