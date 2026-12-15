import { site } from "@/site.config";
import { fitDescription, fitTitle } from "@/lib/meta-fit";

/**
 * Title <= 60 chars (the layout template appends " | brand" only when it fits; use as `{ absolute }`) and
 * description 140-155 chars, built only from the page's own text (see meta-fit.ts).
 */
export function fitMeta(title: string, description: string, extra = "", absolute = false) {
  return {
    title: fitTitle(title, absolute ? "" : ` | ${site.brand}`),
    description: fitDescription(description, [extra, site.shortDescription], 140, 155, [site.brand, `טל' ${site.phone.display}`]),
  };
}
