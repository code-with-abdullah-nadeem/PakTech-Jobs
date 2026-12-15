import type { Metadata } from "next";

// Public profiles are written by their owners. Keeping them out of search
// results removes the reason spam accounts sign up to post backlinks here.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
