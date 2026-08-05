"use client";

import React, { useEffect, useState, useRef } from "react";
import api from "@/lib/api";
import Logo from "@/components/Logo";
import {
    Receipt,
    Plus,
    Search,
    Filter,
    Calendar,
    Printer,
    Download,
    Trash2,
    Edit3,
    X,
    Loader2,
    CheckCircle2,
    Clock,
    AlertCircle,
    FileText,
    Send,
    DollarSign,
    User,
    Mail,
    Building2,
    MapPin,
    Share2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface InvoiceItem {
    serviceName: string;
    description?: string;
    quantity: number;
    unitPrice: number;
    amount: number;
}

interface InvoiceRecord {
    id: string;
    invoiceNumber: string;
    clientName: string;
    clientEmail?: string | null;
    clientCompany?: string | null;
    clientAddress?: string | null;
    status: "DRAFT" | "SENT" | "PAID" | "CANCELLED";
    currency: string;
    items: InvoiceItem[];
    subtotal: number;
    tax: number;
    discount: number;
    totalAmount: number;
    notes?: string | null;
    dueDate?: string | null;
    issueDate: string;
    createdAt: string;
}

interface ServiceOption {
    id: string;
    title: string;
    priceMinUsd?: number;
    priceMinBdt?: number;
}

export default function BillingInvoicePage() {
    const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
    const [services, setServices] = useState<ServiceOption[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState("");

    // Search and filter
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    // Modal & View states
    const [showModal, setShowModal] = useState(false);
    const [viewingInvoice, setViewingInvoice] = useState<InvoiceRecord | null>(null);
    const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // Form state
    const [clientName, setClientName] = useState("");
    const [clientEmail, setClientEmail] = useState("");
    const [clientCompany, setClientCompany] = useState("");
    const [clientAddress, setClientAddress] = useState("");
    const [currency, setCurrency] = useState("USD");
    const [status, setStatus] = useState<"DRAFT" | "SENT" | "PAID" | "CANCELLED">("SENT");
    const [issueDate, setIssueDate] = useState(new Date().toISOString().split("T")[0]);
    const [dueDate, setDueDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() + 14);
        return d.toISOString().split("T")[0];
    });
    const [notes, setNotes] = useState("Thank you for choosing Jantra Software. Payment is due within 14 days of issue date.");
    const [taxRate, setTaxRate] = useState("0");
    const [discountAmount, setDiscountAmount] = useState("0");

    const [items, setItems] = useState<InvoiceItem[]>([
        { serviceName: "", description: "", quantity: 1, unitPrice: 0, amount: 0 }
    ]);

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");

    const printableRef = useRef<HTMLDivElement>(null);

    // Fetch Invoices
    const fetchInvoices = async () => {
        setLoading(true);
        try {
            const params: Record<string, any> = { page, limit: 20 };
            if (searchTerm) params.search = searchTerm;
            if (selectedStatus !== "ALL") params.status = selectedStatus;

            const res = await api.get("/invoices", { params });
            if (res.data?.success) {
                setInvoices(res.data.data || []);
                setTotalPages(res.data.totalPages || 1);
            }
        } catch (err: any) {
            console.error("Failed to load invoices:", err);
            setErrorMsg("Could not fetch billing invoices.");
        } finally {
            setLoading(false);
        }
    };

    // Fetch Available Services for dropdown prefill
    const fetchServices = async () => {
        try {
            const res = await api.get("/services/admin/all");
            if (res.data) {
                const list = Array.isArray(res.data) ? res.data : (res.data.data || []);
                setServices(list);
            }
        } catch (err) {
            console.error("Failed to load services list:", err);
        }
    };

    useEffect(() => {
        fetchInvoices();
    }, [page, selectedStatus]);

    useEffect(() => {
        fetchServices();
    }, []);

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setPage(1);
        fetchInvoices();
    };

    // Item line calculation helpers
    const updateItem = (index: number, field: keyof InvoiceItem, value: any) => {
        const newItems = [...items];
        const current = { ...newItems[index], [field]: value };

        if (field === "quantity" || field === "unitPrice") {
            const qty = Number(current.quantity) || 0;
            const price = Number(current.unitPrice) || 0;
            current.amount = Number((qty * price).toFixed(2));
        }

        newItems[index] = current;
        setItems(newItems);
    };

    const handleServiceSelect = (index: number, serviceTitle: string) => {
        const found = services.find(s => s.title === serviceTitle);
        const price = currency === "BDT" ? (found?.priceMinBdt || found?.priceMinUsd || 0) : (found?.priceMinUsd || 0);
        const newItems = [...items];
        newItems[index] = {
            ...newItems[index],
            serviceName: serviceTitle,
            unitPrice: price,
            amount: Number((newItems[index].quantity * price).toFixed(2))
        };
        setItems(newItems);
    };

    const addItemLine = () => {
        setItems([...items, { serviceName: "", description: "", quantity: 1, unitPrice: 0, amount: 0 }]);
    };

    const removeItemLine = (index: number) => {
        if (items.length <= 1) return;
        setItems(items.filter((_, i) => i !== index));
    };

    // Calculate invoice totals
    const subtotal = items.reduce((sum, item) => sum + (item.amount || 0), 0);
    const taxValue = Number(((subtotal * (Number(taxRate) || 0)) / 100).toFixed(2));
    const discountVal = Number(discountAmount) || 0;
    const totalAmount = Math.max(0, Number((subtotal + taxValue - discountVal).toFixed(2)));

    // Open Modal Create
    const handleCreateClick = () => {
        setEditingInvoice(null);
        setClientName("");
        setClientEmail("");
        setClientCompany("");
        setClientAddress("");
        setCurrency("USD");
        setStatus("SENT");
        setIssueDate(new Date().toISOString().split("T")[0]);
        const d = new Date();
        d.setDate(d.getDate() + 14);
        setDueDate(d.toISOString().split("T")[0]);
        setNotes("Thank you for choosing Jantra Software. Payment is due within 14 days of issue date.");
        setTaxRate("0");
        setDiscountAmount("0");
        setItems([{ serviceName: "", description: "", quantity: 1, unitPrice: 0, amount: 0 }]);
        setSubmitError("");
        setShowModal(true);
    };

    // Open Modal Edit
    const handleEditClick = (inv: InvoiceRecord) => {
        setEditingInvoice(inv);
        setClientName(inv.clientName);
        setClientEmail(inv.clientEmail || "");
        setClientCompany(inv.clientCompany || "");
        setClientAddress(inv.clientAddress || "");
        setCurrency(inv.currency || "USD");
        setStatus(inv.status);
        setIssueDate(new Date(inv.issueDate).toISOString().split("T")[0]);
        setDueDate(inv.dueDate ? new Date(inv.dueDate).toISOString().split("T")[0] : "");
        setNotes(inv.notes || "");
        setTaxRate(inv.subtotal > 0 ? ((inv.tax / inv.subtotal) * 100).toString() : "0");
        setDiscountAmount(inv.discount ? inv.discount.toString() : "0");
        setItems(inv.items && inv.items.length ? inv.items : [{ serviceName: "", description: "", quantity: 1, unitPrice: 0, amount: 0 }]);
        setSubmitError("");
        setShowModal(true);
    };

    // Submit Form
    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitError("");

        if (!clientName.trim()) {
            setSubmitError("Client Name is required.");
            return;
        }

        const validItems = items.filter(i => i.serviceName.trim() && i.amount >= 0);
        if (validItems.length === 0) {
            setSubmitError("Please add at least one valid service item line.");
            return;
        }

        setSubmitting(true);

        const payload = {
            clientName,
            clientEmail: clientEmail || null,
            clientCompany: clientCompany || null,
            clientAddress: clientAddress || null,
            status,
            currency,
            items: validItems,
            subtotal,
            tax: taxValue,
            discount: discountVal,
            totalAmount,
            notes: notes || null,
            issueDate: new Date(issueDate).toISOString(),
            dueDate: dueDate ? new Date(dueDate).toISOString() : null
        };

        try {
            if (editingInvoice) {
                await api.put(`/invoices/${editingInvoice.id}`, payload);
            } else {
                await api.post("/invoices", payload);
            }
            fetchInvoices();
            setShowModal(false);
        } catch (err: any) {
            console.error("Error saving invoice:", err);
            setSubmitError(err.response?.data?.error || "Failed to save official invoice.");
        } finally {
            setSubmitting(false);
        }
    };

    // Quick Update Status (Mark Paid, Cancel, etc.)
    const handleStatusChange = async (id: string, newStatus: string) => {
        try {
            await api.patch(`/invoices/${id}/status`, { status: newStatus });
            fetchInvoices();
            if (viewingInvoice && viewingInvoice.id === id) {
                setViewingInvoice({ ...viewingInvoice, status: newStatus as any });
            }
        } catch (err) {
            console.error("Failed to update status:", err);
        }
    };

    // Delete Invoice
    const confirmDelete = async () => {
        if (!deletingId) return;
        try {
            await api.delete(`/invoices/${deletingId}`);
            fetchInvoices();
            if (viewingInvoice?.id === deletingId) setViewingInvoice(null);
        } catch (err) {
            console.error("Failed to delete invoice:", err);
        } finally {
            setDeletingId(null);
        }
    };

    // Print / PDF Export
    const handlePrint = () => {
        window.print();
    };

    const formatCurrency = (amount: number, curr = "USD") => {
        const symbol = curr === "BDT" ? "৳" : curr === "EUR" ? "€" : "$";
        return `${symbol}${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    return (
        <div className="space-y-6 text-left">
            {/* Header console */}
            <motion.section 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative overflow-hidden rounded-3xl border border-slate-200/60 bg-white/70 p-6 md:p-8 shadow-sm backdrop-blur-md"
            >
                <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-orange-500/10 blur-3xl" />
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <span className="text-[9px] font-black uppercase tracking-[0.2em] text-orange-600 flex items-center gap-1.5">
                            <Receipt className="h-3.5 w-3.5" /> Billing Console
                        </span>
                        <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900 md:text-3xl">
                            Invoices & Billing<span className="text-orange-500">.</span>
                        </h2>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Create, manage, print and auto-generate official client invoices with branded logo & timestamps.
                        </p>
                    </div>
                    <button
                        onClick={handleCreateClick}
                        className="inline-flex items-center justify-center gap-2 bg-slate-950 text-white px-6 py-3 rounded-2xl font-bold hover:bg-orange-600 transition-all shadow-xl shadow-slate-200 active:scale-95 text-xs group shrink-0 cursor-pointer"
                    >
                        <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform duration-300" />
                        <span>Create Official Invoice</span>
                    </button>
                </div>
            </motion.section>

            {/* Error Banner */}
            {errorMsg && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-bold uppercase tracking-wide text-red-600 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {errorMsg}
                </div>
            )}

            {/* Invoices List / Table */}
            <div className="rounded-3xl border border-slate-200/60 bg-white/70 shadow-sm backdrop-blur-md overflow-hidden">
                {/* Search & Filter Header */}
                <div className="p-6 border-b border-slate-200/50 space-y-4">
                    <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
                        <div className="relative flex-1 max-w-lg">
                            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search by Invoice #, Client Name, Company..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-xs font-semibold uppercase tracking-wider text-slate-800 placeholder-slate-400 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/10"
                            />
                        </div>

                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1.5 border border-slate-200 bg-white rounded-2xl px-3.5 py-2.5">
                                <Filter className="w-3.5 h-3.5 text-slate-400" />
                                <select
                                    value={selectedStatus}
                                    onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
                                    className="bg-transparent text-[10px] font-black uppercase tracking-wider text-slate-700 outline-none border-none cursor-pointer"
                                >
                                    <option value="ALL">All Statuses</option>
                                    <option value="SENT">Sent / Pending</option>
                                    <option value="PAID">Paid</option>
                                    <option value="DRAFT">Draft</option>
                                    <option value="CANCELLED">Cancelled</option>
                                </select>
                            </div>
                        </div>
                    </form>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    {loading ? (
                        <div className="py-24 text-center">
                            <Loader2 className="w-8 h-8 animate-spin text-orange-500 mx-auto mb-3" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading invoices...</span>
                        </div>
                    ) : invoices.length > 0 ? (
                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="border-b border-slate-200/50 bg-slate-50/50 text-[10px] font-black uppercase tracking-widest text-slate-500 text-left">
                                    <th className="px-6 py-4">Invoice #</th>
                                    <th className="px-6 py-4">Client / Company</th>
                                    <th className="px-6 py-4">Issued Date</th>
                                    <th className="px-6 py-4">Status</th>
                                    <th className="px-6 py-4 text-right">Total Amount</th>
                                    <th className="px-6 py-4 text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {invoices.map((inv) => (
                                    <tr key={inv.id} className="border-b border-slate-200/50 hover:bg-slate-50/55 transition-colors text-xs font-semibold text-slate-700">
                                        <td className="px-6 py-4.5 whitespace-nowrap font-mono font-bold text-slate-900">
                                            {inv.invoiceNumber}
                                        </td>
                                        <td className="px-6 py-4.5">
                                            <div>
                                                <p className="font-bold text-slate-900">{inv.clientName}</p>
                                                {inv.clientCompany && <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">{inv.clientCompany}</p>}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4.5 whitespace-nowrap text-slate-450">
                                            {new Date(inv.issueDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                        </td>
                                        <td className="px-6 py-4.5 whitespace-nowrap">
                                            <span className={cn(
                                                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[8.5px] font-black uppercase tracking-wider",
                                                inv.status === "PAID" && "bg-emerald-50 text-emerald-700 border border-emerald-100",
                                                inv.status === "SENT" && "bg-blue-50 text-blue-700 border border-blue-100",
                                                inv.status === "DRAFT" && "bg-amber-50 text-amber-700 border border-amber-100",
                                                inv.status === "CANCELLED" && "bg-rose-50 text-rose-700 border border-rose-100"
                                            )}>
                                                {inv.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4.5 whitespace-nowrap text-right font-black text-sm text-slate-900">
                                            {formatCurrency(inv.totalAmount, inv.currency)}
                                        </td>
                                        <td className="px-6 py-4.5 whitespace-nowrap text-center">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <button
                                                    onClick={() => setViewingInvoice(inv)}
                                                    className="p-2 bg-slate-900 text-white hover:bg-orange-600 rounded-xl transition-all shadow-xs text-[10px] font-black uppercase tracking-wider flex items-center gap-1"
                                                >
                                                    <FileText className="w-3.5 h-3.5" /> View / Print
                                                </button>
                                                <button
                                                    onClick={() => handleEditClick(inv)}
                                                    className="p-2 bg-white hover:bg-slate-950 hover:text-white border border-slate-200 rounded-xl transition-all shadow-xs"
                                                    title="Edit Invoice"
                                                >
                                                    <Edit3 className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    onClick={() => setDeletingId(inv.id)}
                                                    className="p-2 bg-white hover:bg-red-500 hover:text-white border border-slate-200 rounded-xl transition-all shadow-xs"
                                                    title="Delete Invoice"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div className="py-24 text-center border-dashed border border-slate-200 m-6 rounded-3xl bg-white/40">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">No invoices found</span>
                            <p className="text-xs text-slate-400">Click "Create Official Invoice" to generate a new invoice.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Modal: Create / Edit Invoice */}
            <AnimatePresence>
                {showModal && (
                    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setShowModal(false)}
                            className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
                        />

                        <motion.div
                            initial={{ opacity: 0, scale: 0.9, y: 30 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 30 }}
                            className="relative w-full max-w-4xl bg-white rounded-[3rem] shadow-2xl border border-white/20 overflow-hidden flex flex-col max-h-[92vh]"
                        >
                            {/* Modal Header */}
                            <div className="flex items-center justify-between p-6 sm:p-8 border-b border-slate-100 shrink-0 bg-slate-50/50">
                                <div>
                                    <span className="text-[9px] font-black uppercase tracking-[0.2em] text-orange-600">Official Invoice Builder</span>
                                    <h3 className="text-xl font-black text-slate-900 uppercase tracking-tight">
                                        {editingInvoice ? `Modify Invoice ${editingInvoice.invoiceNumber}` : "Generate New Client Invoice"}
                                    </h3>
                                </div>
                                <button onClick={() => setShowModal(false)} className="p-3 bg-white hover:bg-slate-900 hover:text-white rounded-2xl border border-slate-200 transition-all cursor-pointer">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="flex-1 overflow-y-auto p-6 sm:p-8">
                                <form onSubmit={handleFormSubmit} className="space-y-6">
                                    {submitError && (
                                        <div className="p-4 bg-red-50 border border-red-200 text-red-600 rounded-2xl text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                                            <AlertCircle className="w-4 h-4 shrink-0" />
                                            {submitError}
                                        </div>
                                    )}

                                    {/* Client Information Section */}
                                    <div className="space-y-4 rounded-3xl border border-slate-200/70 p-5 bg-slate-50/30">
                                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">Client & Billing Information</span>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 ml-1">Client Full Name *</label>
                                                <input
                                                    required
                                                    type="text"
                                                    placeholder="e.g. John Doe / TechCorp CEO"
                                                    value={clientName}
                                                    onChange={(e) => setClientName(e.target.value)}
                                                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-800 outline-none focus:border-orange-500"
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 ml-1">Client Email (Optional)</label>
                                                <input
                                                    type="email"
                                                    placeholder="client@company.com"
                                                    value={clientEmail}
                                                    onChange={(e) => setClientEmail(e.target.value)}
                                                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 outline-none focus:border-orange-500"
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 ml-1">Company / Organization (Optional)</label>
                                                <input
                                                    type="text"
                                                    placeholder="Acme Global Inc."
                                                    value={clientCompany}
                                                    onChange={(e) => setClientCompany(e.target.value)}
                                                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-800 outline-none focus:border-orange-500"
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 ml-1">Billing Address (Optional)</label>
                                                <input
                                                    type="text"
                                                    placeholder="123 Tech Avenue, San Francisco, CA"
                                                    value={clientAddress}
                                                    onChange={(e) => setClientAddress(e.target.value)}
                                                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs font-semibold text-slate-800 outline-none focus:border-orange-500"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Dates & Status Config */}
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 ml-1">Issue Date *</label>
                                            <input
                                                required
                                                type="date"
                                                value={issueDate}
                                                onChange={(e) => setIssueDate(e.target.value)}
                                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 ml-1">Due Date</label>
                                            <input
                                                type="date"
                                                value={dueDate}
                                                onChange={(e) => setDueDate(e.target.value)}
                                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 ml-1">Currency *</label>
                                            <select
                                                value={currency}
                                                onChange={(e) => setCurrency(e.target.value)}
                                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-black uppercase text-slate-800 outline-none cursor-pointer"
                                            >
                                                <option value="USD">USD ($)</option>
                                                <option value="EUR">EUR (€)</option>
                                                <option value="BDT">BDT (৳)</option>
                                            </select>
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 ml-1">Status *</label>
                                            <select
                                                value={status}
                                                onChange={(e) => setStatus(e.target.value as any)}
                                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-black uppercase text-slate-800 outline-none cursor-pointer"
                                            >
                                                <option value="SENT">SENT (Pending)</option>
                                                <option value="PAID">PAID</option>
                                                <option value="DRAFT">DRAFT</option>
                                                <option value="CANCELLED">CANCELLED</option>
                                            </select>
                                        </div>
                                    </div>

                                    {/* Line Items Table */}
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Services & Pricing Line Items</span>
                                            <button
                                                type="button"
                                                onClick={addItemLine}
                                                className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-orange-600 hover:text-slate-900"
                                            >
                                                <Plus className="w-3.5 h-3.5" /> Add Line Item
                                            </button>
                                        </div>

                                        <div className="space-y-3">
                                            {items.map((item, idx) => (
                                                <div key={idx} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                                                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                                                        {/* Service Preset Picker / Title */}
                                                        <div className="md:col-span-5 space-y-1">
                                                            <div className="flex items-center justify-between">
                                                                <label className="text-[8.5px] font-black uppercase tracking-widest text-slate-400">Service Name *</label>
                                                                {services.length > 0 && (
                                                                    <select
                                                                        onChange={(e) => handleServiceSelect(idx, e.target.value)}
                                                                        className="text-[8.5px] font-bold text-orange-600 bg-transparent outline-none cursor-pointer"
                                                                        defaultValue=""
                                                                    >
                                                                        <option value="" disabled>Pre-fill from Services...</option>
                                                                        {services.map(s => (
                                                                            <option key={s.id} value={s.title}>{s.title}</option>
                                                                        ))}
                                                                    </select>
                                                                )}
                                                            </div>
                                                            <input
                                                                required
                                                                type="text"
                                                                placeholder="e.g. Custom AI Agent Development"
                                                                value={item.serviceName}
                                                                onChange={(e) => updateItem(idx, "serviceName", e.target.value)}
                                                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold uppercase text-slate-800 outline-none"
                                                            />
                                                        </div>

                                                        {/* Quantity */}
                                                        <div className="md:col-span-2 space-y-1">
                                                            <label className="text-[8.5px] font-black uppercase tracking-widest text-slate-400">Qty *</label>
                                                            <input
                                                                required
                                                                type="number"
                                                                min="1"
                                                                value={item.quantity}
                                                                onChange={(e) => updateItem(idx, "quantity", Number(e.target.value))}
                                                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none"
                                                            />
                                                        </div>

                                                        {/* Unit Price */}
                                                        <div className="md:col-span-2 space-y-1">
                                                            <label className="text-[8.5px] font-black uppercase tracking-widest text-slate-400">Price ({currency}) *</label>
                                                            <input
                                                                required
                                                                type="number"
                                                                step="any"
                                                                min="0"
                                                                value={item.unitPrice}
                                                                onChange={(e) => updateItem(idx, "unitPrice", Number(e.target.value))}
                                                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none"
                                                            />
                                                        </div>

                                                        {/* Amount */}
                                                        <div className="md:col-span-2 space-y-1">
                                                            <label className="text-[8.5px] font-black uppercase tracking-widest text-slate-400">Total ({currency})</label>
                                                            <div className="px-3 py-2 bg-slate-100 rounded-xl text-xs font-black text-slate-900">
                                                                {formatCurrency(item.amount, currency)}
                                                            </div>
                                                        </div>

                                                        {/* Delete Line */}
                                                        <div className="md:col-span-1 flex items-end justify-center pt-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => removeItemLine(idx)}
                                                                disabled={items.length <= 1}
                                                                className="p-2 text-slate-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Optional Item Description */}
                                                    <input
                                                        type="text"
                                                        placeholder="Optional details (e.g., Deliverable milestone, sprint details)"
                                                        value={item.description || ""}
                                                        onChange={(e) => updateItem(idx, "description", e.target.value)}
                                                        className="w-full bg-white border border-slate-200/70 rounded-xl px-3 py-1.5 text-[11px] font-medium text-slate-600 outline-none"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Calculations: Subtotal, Tax %, Discount, Total */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200/80">
                                        <div className="space-y-2">
                                            <label className="text-[9px] font-black uppercase tracking-widest text-slate-400">Invoice Terms & Notes</label>
                                            <textarea
                                                rows={3}
                                                value={notes}
                                                onChange={(e) => setNotes(e.target.value)}
                                                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-medium text-slate-700 outline-none resize-none"
                                            />
                                        </div>

                                        <div className="space-y-2.5 rounded-2xl bg-slate-50 p-4 border border-slate-200/70 text-xs font-semibold">
                                            <div className="flex items-center justify-between text-slate-600">
                                                <span>Subtotal:</span>
                                                <span className="font-bold text-slate-900">{formatCurrency(subtotal, currency)}</span>
                                            </div>
                                            <div className="flex items-center justify-between gap-4">
                                                <span className="text-slate-600">Tax / VAT (%):</span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="100"
                                                    value={taxRate}
                                                    onChange={(e) => setTaxRate(e.target.value)}
                                                    className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-1 text-right text-xs font-bold outline-none"
                                                />
                                            </div>
                                            <div className="flex items-center justify-between gap-4">
                                                <span className="text-slate-600">Discount ({currency}):</span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={discountAmount}
                                                    onChange={(e) => setDiscountAmount(e.target.value)}
                                                    className="w-24 bg-white border border-slate-200 rounded-lg px-2 py-1 text-right text-xs font-bold outline-none"
                                                />
                                            </div>
                                            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm font-black text-slate-900">
                                                <span>Final Total:</span>
                                                <span className="text-base text-orange-600">{formatCurrency(totalAmount, currency)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="w-full py-4 bg-orange-600 hover:bg-slate-950 text-white font-black uppercase tracking-[0.15em] text-[10px] rounded-2xl shadow-xl flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                                    >
                                        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
                                        <span>Save & Generate Invoice</span>
                                    </button>
                                </form>
                            </div>
                        </motion.div>
                    </div>
                )}

                {/* Official Printable Invoice View Modal */}
                {viewingInvoice && (
                    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setViewingInvoice(null)}
                            className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
                        />

                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative w-full max-w-4xl bg-white rounded-[2rem] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
                        >
                            {/* Toolbar */}
                            <div className="flex items-center justify-between p-4 px-6 border-b border-slate-200 bg-slate-900 text-white shrink-0 print:hidden">
                                <div className="flex items-center gap-3">
                                    <span className="text-xs font-black uppercase tracking-wider text-orange-400">Invoice Preview</span>
                                    <span className="text-xs text-slate-400 font-mono">#{viewingInvoice.invoiceNumber}</span>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={handlePrint}
                                        className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white text-[10px] font-black uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Printer className="w-3.5 h-3.5" /> Print / Save as PDF
                                    </button>

                                    {viewingInvoice.status !== "PAID" && (
                                        <button
                                            onClick={() => handleStatusChange(viewingInvoice.id, "PAID")}
                                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                                        >
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Mark Paid
                                        </button>
                                    )}

                                    <button
                                        onClick={() => setViewingInvoice(null)}
                                        className="p-2 bg-slate-800 text-slate-300 hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            {/* Printable Paper Document */}
                            <div className="flex-1 overflow-y-auto p-8 sm:p-12 bg-white text-slate-900 text-left font-sans select-text" ref={printableRef}>
                                {/* Header Branding */}
                                <div className="flex flex-col sm:flex-row justify-between items-start border-b-2 border-slate-900 pb-8 gap-6">
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-3">
                                            <Logo className="h-10 w-10 text-orange-500" />
                                            <div>
                                                <h1 className="text-2xl font-black uppercase tracking-tight text-slate-950">Jantra Software</h1>
                                                <p className="text-[9px] font-black uppercase tracking-[0.25em] text-slate-500">Custom Software & AI Agent Studio</p>
                                            </div>
                                        </div>
                                        <div className="text-xs text-slate-600 font-medium space-y-0.5 pt-1">
                                            <p>Dhaka, Bangladesh / Remote Global Support</p>
                                            <p>Email: contact@jantrasoft.online | Web: www.jantrasoft.online</p>
                                        </div>
                                    </div>

                                    <div className="text-left sm:text-right space-y-1">
                                        <h2 className="text-3xl font-black uppercase tracking-widest text-slate-900">INVOICE</h2>
                                        <p className="text-sm font-mono font-bold text-orange-600">#{viewingInvoice.invoiceNumber}</p>
                                        <div className="inline-block mt-2">
                                            <span className={cn(
                                                "px-3 py-1 text-[10px] font-black uppercase tracking-widest rounded-full border",
                                                viewingInvoice.status === "PAID" && "bg-emerald-50 text-emerald-700 border-emerald-200",
                                                viewingInvoice.status === "SENT" && "bg-blue-50 text-blue-700 border-blue-200",
                                                viewingInvoice.status === "DRAFT" && "bg-amber-50 text-amber-700 border-amber-200",
                                                viewingInvoice.status === "CANCELLED" && "bg-rose-50 text-rose-700 border-rose-200"
                                            )}>
                                                Status: {viewingInvoice.status}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Dates & Billed To Meta */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 my-8 text-xs">
                                    <div className="space-y-1 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Billed To:</span>
                                        <p className="text-sm font-black text-slate-900 uppercase tracking-wide">{viewingInvoice.clientName}</p>
                                        {viewingInvoice.clientCompany && <p className="font-bold text-slate-700">{viewingInvoice.clientCompany}</p>}
                                        {viewingInvoice.clientEmail && <p className="text-slate-600">{viewingInvoice.clientEmail}</p>}
                                        {viewingInvoice.clientAddress && <p className="text-slate-600">{viewingInvoice.clientAddress}</p>}
                                    </div>

                                    <div className="space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col justify-center">
                                        <div className="flex justify-between">
                                            <span className="font-bold text-slate-500 uppercase text-[10px]">Invoice Date:</span>
                                            <span className="font-bold text-slate-900">{new Date(viewingInvoice.issueDate).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                                        </div>
                                        {viewingInvoice.dueDate && (
                                            <div className="flex justify-between">
                                                <span className="font-bold text-slate-500 uppercase text-[10px]">Payment Due Date:</span>
                                                <span className="font-bold text-slate-900">{new Date(viewingInvoice.dueDate).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                                            </div>
                                        )}
                                        <div className="flex justify-between">
                                            <span className="font-bold text-slate-500 uppercase text-[10px]">Currency:</span>
                                            <span className="font-bold text-orange-600">{viewingInvoice.currency}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Items Table */}
                                <div className="my-8">
                                    <table className="w-full border-collapse">
                                        <thead>
                                            <tr className="border-b-2 border-slate-900 bg-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-700 text-left">
                                                <th className="py-3 px-4">#</th>
                                                <th className="py-3 px-4">Service Description</th>
                                                <th className="py-3 px-4 text-center">Qty</th>
                                                <th className="py-3 px-4 text-right">Unit Price</th>
                                                <th className="py-3 px-4 text-right">Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {viewingInvoice.items.map((item, idx) => (
                                                <tr key={idx} className="border-b border-slate-200 text-xs font-medium">
                                                    <td className="py-3.5 px-4 text-slate-400 font-bold">{idx + 1}</td>
                                                    <td className="py-3.5 px-4">
                                                        <p className="font-bold text-slate-900 uppercase text-xs">{item.serviceName}</p>
                                                        {item.description && <p className="text-[11px] text-slate-500 mt-0.5">{item.description}</p>}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-center font-bold">{item.quantity}</td>
                                                    <td className="py-3.5 px-4 text-right font-mono">{formatCurrency(item.unitPrice, viewingInvoice.currency)}</td>
                                                    <td className="py-3.5 px-4 text-right font-black text-slate-900 font-mono">{formatCurrency(item.amount, viewingInvoice.currency)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Summary Totals */}
                                <div className="flex flex-col sm:flex-row justify-between items-start gap-6 my-8">
                                    <div className="flex-1 text-xs text-slate-600 bg-slate-50 p-4 rounded-2xl border border-slate-100 w-full sm:w-auto">
                                        <p className="font-bold uppercase tracking-wider text-[10px] text-slate-400 mb-1">Notes & Terms</p>
                                        <p className="whitespace-pre-line leading-relaxed">{viewingInvoice.notes || "Thank you for your business."}</p>
                                    </div>

                                    <div className="w-full sm:w-72 space-y-2 text-xs font-semibold bg-slate-900 text-white p-5 rounded-2xl">
                                        <div className="flex justify-between text-slate-300">
                                            <span>Subtotal:</span>
                                            <span>{formatCurrency(viewingInvoice.subtotal, viewingInvoice.currency)}</span>
                                        </div>
                                        {viewingInvoice.tax > 0 && (
                                            <div className="flex justify-between text-slate-300">
                                                <span>Tax / VAT:</span>
                                                <span>{formatCurrency(viewingInvoice.tax, viewingInvoice.currency)}</span>
                                            </div>
                                        )}
                                        {viewingInvoice.discount > 0 && (
                                            <div className="flex justify-between text-emerald-400">
                                                <span>Discount:</span>
                                                <span>-{formatCurrency(viewingInvoice.discount, viewingInvoice.currency)}</span>
                                            </div>
                                        )}
                                        <div className="pt-3 border-t border-slate-700 flex justify-between text-base font-black text-white">
                                            <span>Total Amount:</span>
                                            <span className="text-orange-400">{formatCurrency(viewingInvoice.totalAmount, viewingInvoice.currency)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Official Footer Signature Stamp */}
                                <div className="mt-16 pt-8 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-end gap-6 text-[10px] text-slate-400 uppercase font-semibold">
                                    <div>
                                        <p className="font-bold text-slate-800">Authorized Signature</p>
                                        <p className="mt-8 border-t border-slate-300 pt-1">Jantra Software Finance Team</p>
                                    </div>
                                    <div className="text-left sm:text-right">
                                        <p>Auto-Generated Official Timestamp</p>
                                        <p className="font-mono text-slate-600 mt-1">{new Date(viewingInvoice.createdAt).toLocaleString()}</p>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}

                {/* Delete Modal */}
                {deletingId && (
                    <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setDeletingId(null)}
                            className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="relative w-full max-w-md bg-white rounded-3xl p-8 border border-slate-200 text-center"
                        >
                            <Trash2 className="w-10 h-10 text-red-500 mx-auto mb-4" />
                            <h3 className="text-xl font-black text-slate-900 uppercase">Delete Invoice Record?</h3>
                            <p className="text-xs text-slate-500 my-4">Are you sure you want to permanently remove this invoice record?</p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setDeletingId(null)}
                                    className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs uppercase"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={confirmDelete}
                                    className="flex-1 py-3 rounded-xl bg-red-600 text-white font-bold text-xs uppercase shadow-lg shadow-red-200"
                                >
                                    Delete
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
