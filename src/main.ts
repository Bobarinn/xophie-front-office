import { mountFrontOffice } from './front-office';
import { liveCall } from './live-call';

const params = new URLSearchParams(location.search);
const review = import.meta.env.DEV && params.has('review');
// ?sample=1 plays the sample call, which needs no microphone and saves nothing.
const live = !params.has('sample');

mountFrontOffice(document.querySelector<HTMLElement>('#office')!, {
  params,
  review,
  practice: 'Brightside Dental, Dallas',
  ...(live && { onRing: liveCall(), voiced: true, invitation: 'Ring the bell and talk to it.' }),
  credit: {
    text: 'A portfolio project by Kolade Victor Abobarin.',
    links: { GitHub: 'https://github.com/Bobarinn/xophie-front-office' },
    ...(live && { notice: 'Calls are saved as text.' }),
  },
  // Shift+T opens the time scrubber. Its code is fetched only when it is used.
  onRoom(room, watch, office) {
    const open = async () => (await import('./review')).scrubber(room, watch, office, review);
    let panel: ReturnType<typeof open> | undefined;
    if (review || params.has('debug')) panel = open();
    window.addEventListener('keydown', async (event) => {
      if (event.shiftKey && event.code === 'KeyT' && !event.repeat) {
        if (panel) (await panel).toggle();
        else panel = open();
      }
      if (event.key === 'Escape') (await panel)?.hide();
    });
  },
});
