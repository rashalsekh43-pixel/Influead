export const studyFields = {
  client: "Client name",
  title: "Campaign title",
  logo: "Brand logo path",
  photos: "Photo paths, one per line",
  videos: "HTTPS video links, one per line",
  description: "Campaign description",
  objectives: "Objectives",
  deliverables: "Deliverables",
  metrics: "Actual performance metrics",
  testimonial: "Client-approved testimonial",
};
export const statuses = [
  "New",
  "Contacted",
  "Scheduled",
  "Completed",
  "Cancelled",
];
export function studyData(raw) {
  const result = {};
  for (const key of Object.keys(studyFields)) {
    const value = raw?.[key]?.trim();
    if (
      typeof value !== "string" ||
      value.length > 2000 ||
      (["client", "title", "description"].includes(key) && !value)
    )
      throw Error();
    if (value && ["logo", "photos", "videos"].includes(key)) {
      const urls = value.split(/\r?\n/);
      if (urls.length > (key === "logo" ? 1 : 10)) throw Error();
      for (const path of urls) {
        if (key === "videos") {
          const u = new URL(path);
          if (u.protocol !== "https:" || u.username || u.password)
            throw Error();
        } else if (!/^\/assets\/[\w/-]+\.(?:png|webp|avif|jpe?g)$/i.test(path))
          throw Error();
      }
    }
    result[key] = value;
  }
  return result;
}
