# Blogging presentation check

RMP-Item: mil-notion-n5
RMP-Status: completed

On December 12, 2026, a temporary Chromium session opened the existing Blogging HTML with network access blocked. Themes, Posts and Published each displayed a single panel. Analytics badges appeared on Themes and Published. The refresh warning stayed above the tabs, and reloading restored the selected tab.

The horizon filter had inherited Near and Next from the general roadmap. The editorial board still uses Next and Later. The browser regression test reproduced this mismatch before the template fix. With the corrected template and the same local roadmap and analytics rendered in memory, selecting Now, Next and Later returned 1, 15 and 24 posts respectively. Each visible card matched its filter. Reload restored the Posts tab and Later filter.

The presentation pipeline tests cover save and refresh with fixtures. No Blogging files were written. The saved page will pick up the filter fix on its next render. This check covers presentation only. Authentication, live data comparison and cutover remain open.
