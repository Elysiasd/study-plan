// Apply the appearance saved on the main site before the page paints.
try { var t = localStorage.getItem('studyplan.theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) {}
