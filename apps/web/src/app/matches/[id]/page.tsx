"use client";

import MatchCentre from "@/components/MatchCentre";

export default function MatchDetailPage({ params: { id } }: { params: { id: string } }) {
  return <MatchCentre key={id} matchId={id} />;
}
