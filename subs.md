# AI Engineer Test Case: Sales Chatbot

**Mengantar Recruitment Test Case**

Berikut ini adalah informasi terkait hasil pengerjaan Test Case Pembuatan Chatbot berbasis AI untuk produk ERHA Acneact ACSBP.

## 🔗 Link Aplikasi Chatbot (Live)

[Masukkan Link Vercel/Hosting Publik di Sini]

_(Catatan: Aplikasi ini membutuhkan integrasi database PostgreSQL dengan ekstensi `pgvector` dan kunci API OpenAI yang dikonfigurasi pada server hosting.)_

---

## 🤖 Informasi Model AI & Token

### Model AI yang Digunakan:

- **Language Model:** `gpt-4o-mini` (OpenAI via Vercel AI SDK)
  Digunakan karena efisiensinya dalam memberikan respons yang cepat, relevan, serta biaya yang lebih rendah namun dengan kecerdasan yang cukup tinggi untuk percakapan sales.
- **Embedding Model:** `text-embedding-3-small` (OpenAI)
  Digunakan dalam fitur RAG (Retrieval-Augmented Generation) untuk mencari testimoni pelanggan dan tips tambahan yang relevan dengan pertanyaan spesifik pelanggan.
- **Model Parameters:** Temperature diset pada `0.4` untuk menjaga agar AI tetap kreatif dalam menunjukkan empati namun tetap terarah dan tidak berlebihan. Max Output Tokens diset pada `280` agar balasan tidak terlalu panjang dan tetap nyaman dibaca pengguna.

### Token Usage (Efisiensi):

- Penggunaan token **dicatat pada setiap pesan (per percakapan/turn)** dan disimpan dalam basis data, sehingga efisiensi biaya dapat terpantau.
- Detail token usage (Input Token, Output Token, Total Per Turn, dan Total Sesi) ditampilkan secara transparan di dalam UI aplikasi pada bagian **"Panel Debugging/Konteks"**.
- Diimplementasikan teknik **"Sliding Window Prompt"**. Jika percakapan sudah lebih dari 6 pesan (3 _turn_), pesan-pesan awal akan di-_summary_ (diringkas) secara programatik (tanpa call LLM tambahan yang mahal) dan hanya memori 6 pesan terakhir yang dikirim utuh ke LLM. Hal ini secara signifikan **menghemat Input Token** saat pengguna melakukan chat panjang.

---

## 🏗️ Alur Percakapan (Behavior & Flow Control)

Aplikasi ini **tidak menyerahkan penentuan alur kepada AI sepenuhnya**. State (posisi) pengguna diatur dengan kode dedikasi melalui rule-based engine:

1. **Scoring Intent:** Input pengguna dianalisis untuk mendeteksi _intent score_ (0-100), mendeteksi _pain points_ (jerawat meradang, minyak), keluhan, dan jenis kulit.
2. **7-Stage Sales Flow:** Percakapan dipaksa beralih melalui 7 tahap (Sapa -> Pembukaan -> Konsultasi -> Testimoni -> Promo -> Closing -> Penutup). Transisi ini dihitung secara deterministik (contoh: jika intent = 60%, langsung masuk tahap closing).
3. **Dynamic Prompting:** Di setiap _stage_, sistem menyuntikkan instruksi khusus (_system prompt_) yang berbeda kepada Model AI agar gaya bahasanya sesuai dengan tahap tersebut.
4. **Guardrails (Keamanan):** Setiap output dari AI disaring. Jika AI mencoba mengarang promo, atau memberikan klaim medis yang melanggar ketentuan BPOM, AI dipaksa untuk _regenerate_ respons yang lebih aman.

## 🗄️ Manajemen Product Knowledge

Informasi produk ERHA ACSBP ditangani dengan **Two-Layer Architecture**:

1. **Layer 1 (Database Relasional - Single Source of Truth):** Harga, kemasan, nomor BPOM, dan kandungan wajib diambil langsung dari database relasional untuk menjaga _akurasi mutlak_ sehingga AI tidak akan pernah berhalusinasi mengenai harga.
2. **Layer 2 (RAG & Vector Search):** Artikel, _tips and trick_, serta ratusan testimoni dimasukkan ke dalam Vector Database (`pgvector`). Jika keluhan pengguna cocok, sistem akan mengambil _testimoni paling relevan_ (misal: "Amanda" untuk pengguna berjerawat radang, atau "Silmi" untuk jerawat bulanan).
