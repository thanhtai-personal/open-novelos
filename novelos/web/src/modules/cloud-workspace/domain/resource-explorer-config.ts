/** Set VITE_NOVELOS_RESOURCE_EXPLORER=false to restore the previous record rail. */
export const resourceExplorerEnabled = import.meta.env.VITE_NOVELOS_RESOURCE_EXPLORER !== "false";

export type ResourceExplorerSearch = {
  rq?: string;
  rs?: string;
  rtag?: string;
  rt?: string;
  rc?: string;
  rf?: string;
  rscope?: string;
  rg?: string;
  rsort?: string;
  rp?: string;
  rsel?: string;
};

export function resourceSourceFormat(sourceRef: string): string {
  return /\.(md|txt|pdf|png|jpe?g|webp|mp4|mov|json|csv|html)$/iu.exec(sourceRef)?.[1].toLowerCase() ?? "";
}
