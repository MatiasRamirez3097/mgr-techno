export type SupplierDTO = {
    id: string;
    taxId: string | null;
    name: string;
    email: string;
    phone: string;
    website: string;
    address: {
        street: string;
        city: string;
        state: string;
        zip: string;
        country: string;
    };
    contactName: string;
    notes: string;
    // Garantía del proveedor en meses (null = no cargada)
    warrantyMonths: number | null;
    // Moneda con la que arranca una compra nueva
    defaultCurrency: "ARS" | "USD";
    isActive: boolean;
    createdAt?: Date;
    updatedAt?: Date;
};
