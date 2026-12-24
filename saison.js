/* MEDIC'S – décor saisonnier (Noël). Actif seulement du 20 décembre au 2 janvier, il disparaît tout seul ensuite.
   Aperçu forcé : ajouter ?noel=1 à l'adresse. Désactivable dans Réglages (clé medics:noel). */
(function () {
  var KEY = "medics:noel";
  function inSeason(date) {
    var m = date.getMonth() + 1, d = date.getDate();
    return (m === 12 && d >= 20) || (m === 1 && d <= 2);
  }
  function forced() { try { return /[?&]noel=1/.test(location.search); } catch (e) { return false; } }
  function userOff() { try { return localStorage.getItem(KEY) === "0"; } catch (e) { return false; } }
  function available() { return forced() || inSeason(new Date()); }
  function snow(on) {
    var layer = document.getElementById("neige");
    if (!on) { if (layer) layer.remove(); return; }
    if (layer || !document.body) return;
    layer = document.createElement("div");
    layer.id = "neige"; layer.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 22; i++) {
      var f = document.createElement("i");
      f.style.left = (i * 4.6 + (i % 3) * 1.3) + "%";
      f.style.animationDuration = (9 + (i * 7) % 9) + "s";
      f.style.animationDelay = "-" + ((i * 5) % 13) + "s";
      f.style.setProperty("--s", (3 + (i % 4)) + "px");
      f.style.setProperty("--d", ((i % 2 ? 1 : -1) * (14 + i % 5 * 6)) + "px");
      layer.appendChild(f);
    }
    document.body.appendChild(layer);
    var g = document.createElement("div");
    g.id = "guirlande"; g.setAttribute("aria-hidden", "true");
    document.body.appendChild(g);
  }
  function apply() {
    var on = available() && !userOff();
    if (on) document.documentElement.setAttribute("data-saison", "noel");
    else document.documentElement.removeAttribute("data-saison");
    if (document.body) { snow(on); if (!on) { var g = document.getElementById("guirlande"); if (g) g.remove(); } }
    return on;
  }
  window.Saison = {
    available: available,
    actif: function () { return available() && !userOff(); },
    set: function (on) { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) { /* private mode */ } apply(); }
  };
  apply();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply); else apply();
})();
