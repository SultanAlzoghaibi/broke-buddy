const BROKE_VIDEO_ID = 'uyAQyEgKCxI';

function showPovOverlay() {
  if (document.getElementById('broke-buddy-pov')) return;

  const wrap = document.createElement('div');
  wrap.id = 'broke-buddy-pov';
  wrap.innerHTML = `
    <div class="pov-label">POV YOUR BROKE</div>
    <div class="pov-emoji">🫵😂</div>
    <div class="pov-bar"></div>
  `;
  document.body.appendChild(wrap);
}

if (location.hostname.includes('youtube.com') && location.href.includes(BROKE_VIDEO_ID)) {
  chrome.storage.session.get('brokeBuddyPov', ({ brokeBuddyPov }) => {
    if (brokeBuddyPov) {
      showPovOverlay();
      chrome.storage.session.remove('brokeBuddyPov');
    }
  });
}
