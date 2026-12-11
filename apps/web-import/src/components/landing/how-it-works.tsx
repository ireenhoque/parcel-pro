import { ClipboardList, MapPin, Package, Search } from "lucide-react";

const steps = [
  {
    title: "Book your parcel online",
    description: "Create an account and enter parcel details, including origin and destination branches.",
    icon: ClipboardList,
  },
  {
    title: "Drop off at the origin branch",
    description: "Take your parcel to the selected origin branch so the team can receive it for processing.",
    icon: MapPin,
  },
  {
    title: "Track with your tracking ID",
    description: "Use the tracking ID to check delivery progress when tracking updates are available.",
    icon: Search,
  },
  {
    title: "Receive at the destination",
    description: "The parcel is delivered or made available through the destination branch workflow.",
    icon: Package,
  },
];

export function HowItWorks() {
  return (
    <section id="branches" className="border-b border-border bg-background py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">How It Works</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Simple steps from booking to delivery
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            ParcelPro is designed around a practical branch workflow, making it easy for customers and
            staff to understand each stage of delivery.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="relative rounded-xl border border-border bg-card p-6">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="text-sm font-semibold text-muted-foreground">Step {index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-foreground">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
