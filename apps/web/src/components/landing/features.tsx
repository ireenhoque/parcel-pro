import { Clock3, MapPinned, ShieldCheck, Wallet } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const features = [
  {
    title: "Reliable delivery",
    description:
      "A branch-based delivery process designed to keep parcel handoffs organized and accountable.",
    icon: ShieldCheck,
  },
  {
    title: "Easy parcel tracking",
    description:
      "Track parcels using a tracking ID so customers can follow progress from booking to delivery.",
    icon: Clock3,
  },
  {
    title: "Transparent pricing",
    description:
      "Delivery charges are calculated by clear rules based on route and parcel weight.",
    icon: Wallet,
  },
  {
    title: "Convenient branch service",
    description:
      "Choose origin and destination branches that fit your location and delivery needs.",
    icon: MapPinned,
  },
];

export function Features() {
  return (
    <section id="about" className="border-b border-border bg-muted/30 py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Why Choose ParcelPro</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Built for clear, dependable courier service
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            ParcelPro gives Bangla Express Courier Ltd. a simple way to manage parcel bookings,
            branch handoffs, and customer communication.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title} className="h-full">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-6">
                    {feature.description}
                  </CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
