import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { env } from "@/lib/config/env";

export default function Home() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 p-8 dark:bg-black">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">{env.APP_NAME}</CardTitle>
          <CardDescription>Chat coming soon.</CardDescription>
        </CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          Phase 1 scaffold: health route, structured logging, and tracing are
          live.
        </CardContent>
      </Card>
    </div>
  );
}
