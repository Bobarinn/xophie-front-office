import { mountFrontOffice } from './front-office';
import { liveCall } from './live-call';

const review = import.meta.env.DEV && new URLSearchParams(location.search).has('review');

const open = new Map<HTMLElement, () => void>();

// The office as a visitor meets it, here and on the website. Returns a function
// that closes it and gives the graphics chip back. `privacy` is the address of a
// page about what is saved. Asking twice for the same element opens one office,
// so a page can start it before the rest of its code is ready.
export function openOffice(el: HTMLElement, privacy?: string) {
  const already = open.get(el);
  if (already) return already;
  const params = new URLSearchParams(location.search);
  // ?sample=1 plays the sample call, which needs no microphone and saves nothing.
  const live = !params.has('sample');
  const closing = new AbortController();
  const { signal } = closing;

  const office = mountFrontOffice(el, {
    params,
    review,
    practice: 'Brightside Dental, Dallas',
    ...(live && { onRing: liveCall(), voiced: true, invitation: 'Ring the bell and talk to it.' }),
    credit: {
      text: 'A portfolio project by Kolade Victor Abobarin.',
      links: { GitHub: 'https://github.com/Bobarinn/xophie-front-office' },
      ...(live && { notice: { text: 'Calls are saved as text.', links: privacy ? { Privacy: privacy } : {} } }),
    },
    // Shift+T opens the time scrubber. Its code is fetched only when it is used.
    onRoom(room, watch, handle) {
      const load = async () => (await import('./review')).scrubber(room, watch, handle, review);
      let panel: ReturnType<typeof load> | undefined;
      if (review || params.has('debug')) panel = load();
      window.addEventListener(
        'keydown',
        async (event) => {
          if (event.shiftKey && event.code === 'KeyT' && !event.repeat) {
            if (panel) (await panel).toggle();
            else panel = load();
          }
          if (event.key === 'Escape') (await panel)?.hide();
        },
        { signal },
      );
      signal.addEventListener('abort', async () => (await panel)?.remove(), { once: true });
    },
  });

  const close = () => {
    open.delete(el);
    closing.abort();
    office.destroy();
  };
  open.set(el, close);
  return close;
}
