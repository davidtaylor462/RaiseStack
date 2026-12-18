import { CompanyTabs } from "@/components/company-tabs";

export default async function CompanyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="space-y-6">
      <CompanyTabs id={id} />
      {children}
    </div>
  );
}
