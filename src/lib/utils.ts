import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function sanitizeExternalUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeHtml(dirty: string): string {
  if (!dirty || typeof dirty !== "string") return "";
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return dirty.replace(/<[^>]*>/g, "");
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(dirty, "text/html");
  const blockedTags = ["script", "style", "iframe", "object", "embed", "svg", "math", "link", "meta", "base"];
  blockedTags.forEach((tag) => {
    doc.querySelectorAll(tag).forEach((el) => el.remove());
  });
  doc.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || name === "srcdoc") {
        el.removeAttribute(attr.name);
      } else if (name === "href" || name === "src") {
        const safe = sanitizeExternalUrl(attr.value);
        if (!safe) {
          el.removeAttribute(attr.name);
        } else {
          el.setAttribute(attr.name, safe);
        }
      }
    }
    if (el.tagName.toLowerCase() === "a") {
      el.setAttribute("rel", "noopener noreferrer");
    }
  });
  return doc.body.innerHTML;
}
