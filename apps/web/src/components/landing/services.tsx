import { FileText, Laptop, Package, Shield } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const services = [
  {
    title: "Document delivery",
    description: "Send important papers and documents with careful handling and clear tracking.",
    icon: FileText,
  },
  {
    title: "Parcel delivery",
    description: "Ship everyday parcels between branches with a straightforward booking process.",
    icon: Package,
  },
  {
    title: "Electronics delivery",
    description: "Transport electronic items with extra attention during branch handoffs.",
    icon: Laptop,
  },
  {
    title: "Fragile item delivery",
    description: "Mark fragile items for delivery so they can be handled with appropriate care.",
    icon: Shield,
  },
];

export function Services() {
  return (
    <section className="border-b border-border bg-muted/30 py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Our Services</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Delivery options for common parcel needs
          </h2>
          <p className="mt-4 text-base leading-7 text-muted-foreground">
            From documents to fragile packages, ParcelPro supports the everyday delivery services
            customers expect from a courier company.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((service) => {
            const Icon = service.icon;
            return (
              <Card key={service.title} className="h-full transition-shadow hover:shadow-md">
                <CardHeader>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="mt-2 text-lg">{service.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-6">
                    {service.description}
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
