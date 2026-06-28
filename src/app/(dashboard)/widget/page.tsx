import { Sliders } from "lucide-react";

export default function WidgetPage() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-8">
      <div className="w-16 h-16 border-2 border-border bg-muted flex items-center justify-center shadow-md">
        <Sliders className="w-8 h-8 text-muted-foreground" />
      </div>
      <div>
        <h1 className="text-2xl font-bold mb-1">Widget Customizer</h1>
        <p className="text-muted-foreground">
          Widget customizer is coming in Phase 6.
        </p>
      </div>
    </div>
  );
}
