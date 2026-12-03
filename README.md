# Transfer / Purchase Requisition (Vercel)

- `index.html` หน้าเว็บ (ฟอร์ม + สมุดคุม + พิมพ์หน้า-หลัง)
- `api/req.js` ออกเลขที่ / บันทึก / สมุดคุม เก็บใน Vercel Blob
- ต้องต่อ Blob store กับโปรเจกต์ (ได้ตัวแปร BLOB_READ_WRITE_TOKEN) ก่อนใช้ออกเลขที่
- แก้เลขล่าสุดของแต่ละเดือนที่ `FLOOR` ใน api/req.js
