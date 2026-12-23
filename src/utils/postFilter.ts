import type { CollectionEntry } from "astro:content";
import { SHOW_LOCAL_POSTS } from "astro:env/server";
import { SITE } from "@/config";

const postFilter = ({ data }: CollectionEntry<"blog">) => {
  const isPublishTimePassed =
    Date.now() >
    new Date(data.pubDatetime).getTime() - SITE.scheduledPostMargin;
  const isVisibleOnCurrentTarget = !data.localOnly || SHOW_LOCAL_POSTS;
  return (
    !data.draft &&
    isVisibleOnCurrentTarget &&
    (import.meta.env.DEV || isPublishTimePassed)
  );
};

export default postFilter;
