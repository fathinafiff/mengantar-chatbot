"use client";

import { useState, useEffect, useCallback } from "react";
import {
  BookOpen,
  Plus,
  Trash2,
  FileText,
  Package,
  Loader2,
  Database,
  X,
  ChevronDown,
  ChevronRight,
  DollarSign,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────

interface Product {
  id: string;
  name: string;
  shortName: string | null;
  price: string;
  category: string | null;
  description: string | null;
  createdAt: string;
}

interface KnowledgeDocument {
  id: string;
  title: string;
  type: string;
  productId: string | null;
  productName: string | null;
  createdAt: string;
  chunkCount: number;
}

// ─── Component ────────────────────────────────────────────────────────

export default function KnowledgePanel() {
  const [products, setProducts] = useState<Product[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form toggles
  const [showProductForm, setShowProductForm] = useState(false);
  const [showDocForm, setShowDocForm] = useState(false);

  // Product form
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productDesc, setProductDesc] = useState("");
  const [submittingProduct, setSubmittingProduct] = useState(false);

  // Doc form
  const [docTitle, setDocTitle] = useState("");
  const [docContent, setDocContent] = useState("");
  const [docType, setDocType] = useState<"product" | "article">("article");
  const [docProductId, setDocProductId] = useState("");
  const [submittingDoc, setSubmittingDoc] = useState(false);

  // Expanded products
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [prodRes, docRes] = await Promise.all([
        fetch("/api/products"),
        fetch("/api/knowledge"),
      ]);

      if (prodRes.ok) {
        const data = await prodRes.json();
        setProducts(data.products);
      }
      if (docRes.ok) {
        const data = await docRes.json();
        setDocuments(data.documents);
      }
    } catch {
      setError(
        "Database not available. Start PostgreSQL with: docker compose up -d",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const showSuccess = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 3000);
  };

  // ─── Seed ─────────────────────────────────────────────────────────

  const handleSeed = async () => {
    setSeeding(true);
    setError(null);
    try {
      const res = await fetch("/api/knowledge/seed", { method: "POST" });
      if (res.ok) {
        showSuccess("Product knowledge seeded successfully!");
        fetchData();
      } else {
        const data = await res.json();
        setError(data.error || "Failed to seed");
      }
    } catch {
      setError("Failed to seed knowledge");
    } finally {
      setSeeding(false);
    }
  };

  // ─── Add Product ──────────────────────────────────────────────────

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim() || !productPrice.trim()) return;

    setSubmittingProduct(true);
    setError(null);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: productName,
          price: productPrice,
          category: productCategory || undefined,
          description: productDesc || undefined,
        }),
      });
      if (res.ok) {
        showSuccess("Product added!");
        setProductName("");
        setProductPrice("");
        setProductCategory("");
        setProductDesc("");
        setShowProductForm(false);
        fetchData();
      } else {
        const data = await res.json();
        setError(data.error || "Failed to add product");
      }
    } catch {
      setError("Failed to add product");
    } finally {
      setSubmittingProduct(false);
    }
  };

  // ─── Add Document ─────────────────────────────────────────────────

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) return;

    setSubmittingDoc(true);
    setError(null);
    try {
      const res = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: docTitle,
          content: docContent,
          type: docType,
          productId: docProductId || undefined,
        }),
      });
      if (res.ok) {
        showSuccess("Document added & embedded!");
        setDocTitle("");
        setDocContent("");
        setDocType("article");
        setDocProductId("");
        setShowDocForm(false);
        fetchData();
      } else {
        const data = await res.json();
        setError(data.error || "Failed to add document");
      }
    } catch {
      setError("Failed to add document");
    } finally {
      setSubmittingDoc(false);
    }
  };

  // ─── Delete Document ──────────────────────────────────────────────

  const handleDeleteDoc = async (id: string) => {
    if (!confirm("Delete this document?")) return;
    try {
      const res = await fetch(`/api/knowledge/${id}`, { method: "DELETE" });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== id));
        showSuccess("Document deleted");
      }
    } catch {
      setError("Failed to delete");
    }
  };

  // ─── Toggle Expand ────────────────────────────────────────────────

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ─── Derived Data ─────────────────────────────────────────────────

  const productDocs = (productId: string) =>
    documents.filter((d) => d.productId === productId);

  const standaloneDocs = documents.filter((d) => !d.productId);

  // ─── Render ───────────────────────────────────────────────────────

  if (loading) {
    return (
      <section className="knowledge-panel">
        <div className="knowledge-empty">
          <Loader2 size={24} className="spin" />
          <p>Loading knowledge base...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="knowledge-panel">
      {/* Header */}
      <div className="knowledge-header">
        <div className="knowledge-header-left">
          <div className="knowledge-icon">
            <BookOpen size={20} />
          </div>
          <div>
            <h3 className="knowledge-title">Knowledge Base</h3>
            <p className="knowledge-sub">
              {products.length} product{products.length !== 1 ? "s" : ""} •{" "}
              {documents.length} document{documents.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
        <div className="knowledge-actions">
          <button
            className="btn-secondary"
            onClick={handleSeed}
            disabled={seeding}
          >
            {seeding ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Database size={14} />
            )}
            Seed Data
          </button>
        </div>
      </div>

      {/* Alerts */}
      {error && <div className="knowledge-alert error">{error}</div>}
      {success && <div className="knowledge-alert success">{success}</div>}

      <div className="knowledge-list">
        {/* ─── Products Section ─────────────────────────────────────── */}
        <div className="kb-section-header">
          <h4 className="kb-section-title">
            <Package size={16} /> Products
          </h4>
          <button
            className="btn-sm"
            onClick={() => setShowProductForm(!showProductForm)}
          >
            {showProductForm ? <X size={12} /> : <Plus size={12} />}
            {showProductForm ? "Cancel" : "Add Product"}
          </button>
        </div>

        {/* Add Product Form */}
        {showProductForm && (
          <form className="knowledge-form" onSubmit={handleAddProduct}>
            <div className="form-row">
              <div className="form-group flex-1">
                <label className="form-label">Product Name *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. ERHA Acneact ACSBP"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Price *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Rp110.900"
                  value={productPrice}
                  onChange={(e) => setProductPrice(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Facial Cleanser"
                value={productCategory}
                onChange={(e) => setProductCategory(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea
                className="form-textarea"
                placeholder="Product description..."
                value={productDesc}
                onChange={(e) => setProductDesc(e.target.value)}
                rows={3}
              />
            </div>
            <button
              type="submit"
              className="btn-primary"
              disabled={submittingProduct}
            >
              {submittingProduct ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Plus size={14} />
              )}
              {submittingProduct ? "Adding..." : "Add Product"}
            </button>
          </form>
        )}

        {/* Product List */}
        {products.length === 0 && !showProductForm ? (
          <div className="kb-empty-inline">
            <Package size={18} />
            <span>
              No products yet — click &quot;Seed Data&quot; or add one manually
            </span>
          </div>
        ) : (
          products.map((p) => {
            const docs = productDocs(p.id);
            const isExpanded = expanded.has(p.id);
            return (
              <div key={p.id} className="kb-product-card">
                <div
                  className="kb-product-row"
                  onClick={() => toggleExpand(p.id)}
                >
                  <div className="kb-product-left">
                    {isExpanded ? (
                      <ChevronDown size={16} />
                    ) : (
                      <ChevronRight size={16} />
                    )}
                    <div className="kb-product-icon">
                      <Package size={16} />
                    </div>
                    <div>
                      <p className="kb-product-name">{p.name}</p>
                      <div className="knowledge-doc-meta">
                        <span className="kb-price">
                          <DollarSign size={10} />
                          {p.price}
                        </span>
                        {p.category && (
                          <span className="knowledge-badge product">
                            {p.category}
                          </span>
                        )}
                        <span className="knowledge-chunks">
                          {docs.length} doc{docs.length !== 1 ? "s" : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="kb-product-docs">
                    {docs.length === 0 ? (
                      <p className="kb-no-docs">
                        No documents linked to this product
                      </p>
                    ) : (
                      docs.map((doc) => (
                        <div key={doc.id} className="knowledge-doc nested">
                          <div className="knowledge-doc-left">
                            <div className="knowledge-doc-icon">
                              <FileText size={14} />
                            </div>
                            <div>
                              <p className="knowledge-doc-title">{doc.title}</p>
                              <div className="knowledge-doc-meta">
                                <span className="knowledge-badge product">
                                  product
                                </span>
                                <span className="knowledge-chunks">
                                  {doc.chunkCount} chunks
                                </span>
                              </div>
                            </div>
                          </div>
                          <button
                            className="knowledge-delete"
                            onClick={() => handleDeleteDoc(doc.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* ─── Standalone Articles Section ──────────────────────────── */}
        <div className="kb-section-header" style={{ marginTop: 16 }}>
          <h4 className="kb-section-title">
            <FileText size={16} /> Articles & Knowledge
          </h4>
          <button
            className="btn-sm"
            onClick={() => setShowDocForm(!showDocForm)}
          >
            {showDocForm ? <X size={12} /> : <Plus size={12} />}
            {showDocForm ? "Cancel" : "Add Document"}
          </button>
        </div>

        {/* Add Document Form */}
        {showDocForm && (
          <form className="knowledge-form" onSubmit={handleAddDoc}>
            <div className="form-group">
              <label className="form-label">Title *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Tips Merawat Kulit Berminyak"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                required
              />
            </div>
            <div className="form-row">
              <div className="form-group flex-1">
                <label className="form-label">Type</label>
                <select
                  className="form-input"
                  value={docType}
                  onChange={(e) =>
                    setDocType(e.target.value as "product" | "article")
                  }
                >
                  <option value="article">📄 Article</option>
                  <option value="product">📦 Product Info</option>
                </select>
              </div>
              <div className="form-group flex-1">
                <label className="form-label">Link to Product</label>
                <select
                  className="form-input"
                  value={docProductId}
                  onChange={(e) => setDocProductId(e.target.value)}
                >
                  <option value="">None (standalone)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.shortName || p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Content *</label>
              <textarea
                className="form-textarea"
                placeholder="Paste article or product information..."
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                rows={6}
                required
              />
            </div>
            <button
              type="submit"
              className="btn-primary"
              disabled={submittingDoc}
            >
              {submittingDoc ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Plus size={14} />
              )}
              {submittingDoc ? "Embedding..." : "Add & Embed Document"}
            </button>
          </form>
        )}

        {/* Standalone Docs List */}
        {standaloneDocs.length === 0 && !showDocForm ? (
          <div className="kb-empty-inline">
            <FileText size={18} />
            <span>No standalone articles yet</span>
          </div>
        ) : (
          standaloneDocs.map((doc) => (
            <div key={doc.id} className="knowledge-doc">
              <div className="knowledge-doc-left">
                <div className="knowledge-doc-icon">
                  <FileText size={16} />
                </div>
                <div>
                  <p className="knowledge-doc-title">{doc.title}</p>
                  <div className="knowledge-doc-meta">
                    <span className="knowledge-badge article">article</span>
                    <span className="knowledge-chunks">
                      {doc.chunkCount} chunks
                    </span>
                    <span className="knowledge-date">
                      {new Date(doc.createdAt).toLocaleDateString("id-ID")}
                    </span>
                  </div>
                </div>
              </div>
              <button
                className="knowledge-delete"
                onClick={() => handleDeleteDoc(doc.id)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
