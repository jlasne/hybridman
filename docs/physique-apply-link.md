# Open the PHYSIQUE application from a link

Hybridman links to Diogo's coaching with this URL:

    https://www.physiquebydiogo.com/?apply=1#coach

Today that URL lands on the coach section. To open the application pop-up directly,
add these 2 lines at the end of `applyModal()` in `js/main.js` on physiquebydiogo.com,
right after the `[data-open-apply]` buttons are wired:

```js
const wantsApply = new URLSearchParams(location.search).has('apply') || location.hash === '#apply';
if (wantsApply) open();
```

No change is needed on the Hybridman side once this ships.
