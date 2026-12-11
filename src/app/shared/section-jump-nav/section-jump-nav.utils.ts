import { isPlatformBrowser } from '@angular/common';

export function scrollToSection(document: Document, platformId: object, anchorId: string): void {
  if (!isPlatformBrowser(platformId)) {
    return;
  }

  const sectionElement = document.getElementById(anchorId);
  if (!sectionElement) {
    return;
  }

  const location = document.defaultView?.location;
  if (location) {
    const nextUrl = `${location.pathname}${location.search}#${anchorId}`;
    document.defaultView?.history.replaceState(null, '', nextUrl);
  }

  sectionElement.scrollIntoView({
    block: 'start',
    inline: 'nearest',
    behavior: 'smooth',
  });
}
