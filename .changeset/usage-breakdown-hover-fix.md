---
'@getmunin/dashboard-pages': patch
---

The usage detail pages get a visible back link to Usage (arrow and link colour, as on a journey's page) in place of the plain breadcrumb. Hovering the day-by-day chart now highlights only the day under the pointer instead of every day: the dashboard's outer wrapper carried a stray `group` class, which made every `group-hover` style below it fire whenever the pointer was anywhere on the page. Removing it also fixes the same effect on the usage key-figure tiles and the journeys back link.
