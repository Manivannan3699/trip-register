"use client";
import { Button, Empty } from "@/components/ui";
export default function Error({ reset }: { reset: () => void }) { return <Empty title="This page could not load"><p>Check your connection and try again. Nothing you saved is lost.</p><Button variant="primary" className="mt-4" onClick={reset}>Try again</Button></Empty>; }
