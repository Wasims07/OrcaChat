declare module "turndown-plugin-gfm" {
  import type TurndownService from "turndown";

  type Rule = (service: TurndownService) => void;

  export const gfm: Rule;
  export const tables: Rule;
  export const strikethrough: Rule;
  export const taskListItems: Rule;
}