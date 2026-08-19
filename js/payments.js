// ═══════════════════════════════════════════════════
//   QuickBite – Payments Module v3.0
//   Pago Móvil · Transferencia · Efectivo
// ═══════════════════════════════════════════════════
'use strict';

const Payments = (() => {

  // ── VENEZUELAN BANKS ─────────────────────────────
  const BANKS = [
    { code:'0102', name:'Banco de Venezuela (BDV)'     },
    { code:'0104', name:'Venezuela-Venezuela'           },
    { code:'0105', name:'Banco Mercantil'              },
    { code:'0108', name:'Banco Provincial (BBVA)'      },
    { code:'0114', name:'Bancaribe'                    },
    { code:'0115', name:'Banco Exterior'               },
    { code:'0116', name:'Banco Occidental de Descuento (BOD)' },
    { code:'0128', name:'Banco Caroní'                 },
    { code:'0134', name:'Banesco'                      },
    { code:'0137', name:'Banco Sofitasa'               },
    { code:'0138', name:'Banco Plaza'                  },
    { code:'0146', name:'Banco de la Gente Emprendedora (BanGente)' },
    { code:'0151', name:'BFC Banco Fondo Común'        },
    { code:'0156', name:'Banco 100% Banco'             },
    { code:'0157', name:'Delsur Banco Universal'       },
    { code:'0163', name:'Banco del Tesoro'             },
    { code:'0166', name:'Banco Agrícola de Venezuela'  },
    { code:'0168', name:'Bancrecer'                    },
    { code:'0169', name:'Mi Banco'                     },
    { code:'0171', name:'Banco Activo'                 },
    { code:'0172', name:'Bancamiga'                    },
    { code:'0173', name:'Banco Internacional de Desarrollo (BID)' },
    { code:'0174', name:'Banplus Banco Universal'      },
    { code:'0175', name:'Banco Bicentenario'           },
    { code:'0177', name:'Banfanb'                      },
    { code:'0190', name:'Citibank'                     },
    { code:'0191', name:'BN Banca'                     },
    { code:'0601', name:'Instituto Municipal de Crédito Popular (BANAP)' },
    { code:'0603', name:'Fondo de Valores Inmobiliarios' },
    { code:'0614', name:'Bangente'                     },
  ];

  const DENOMINATIONS = ['$1','$2','$5','$10','$20','$50','$100'];

  // ── PUBLIC METHODS ────────────────────────────────

  const getBizInfo = () => {
    const s = DB.setting() || {};
    return {
      pagoMovilBank:    s.pagoMovilBank    || 'Banesco (0134)',
      pagoMovilPhone:   s.pagoMovilPhone   || '0424-000-0000',
      pagoMovilHolder:  s.pagoMovilHolder  || 'QuickBite C.A.',
      pagoMovilId:      s.pagoMovilId      || 'J-000000000',
      transferBank:     s.transferBank     || 'Banesco',
      transferAccount:  s.transferAccount  || '01340000000000000000',
      transferName:     s.transferName     || 'QuickBite C.A.',
      transferRIF:      s.transferRIF      || 'J-000000000',
    };
  };

  const bankOptionsHTML = (placeholder) => {
    const ph = placeholder ? `<option value="" disabled selected>${placeholder}</option>` : '';
    return ph + BANKS.map(b => `<option value="${b.name}">${b.name}</option>`).join('');
  };

  const getDenominations = () => DENOMINATIONS;

  // ── PAYMENT PROCESSING ────────────────────────────
  const process = (method, data) => {
    if (method === 'pago_movil') {
      if (!data.bank || data.bank === '') throw new Error('Selecciona tu banco emisor');
      if (!data.phone || data.phone.length < 10) throw new Error('Ingresa un número de teléfono válido');
      if (!data.reference || data.reference.length < 4) throw new Error('Ingresa el número de referencia');
      return {
        method: 'pago_movil',
        status: 'pending',
        data: {
          bank: data.bank,
          phone: data.phone.replace(/[-\s]/g, ''),
          reference: data.reference.trim(),
        },
      };
    }

    if (method === 'transferencia') {
      if (!data.bank || data.bank === '') throw new Error('Selecciona tu banco emisor');
      if (!data.reference || data.reference.length < 4) throw new Error('Ingresa el número de comprobante');
      return {
        method: 'transferencia',
        status: 'pending',
        data: {
          bank: data.bank,
          reference: data.reference.trim(),
        },
      };
    }

    if (method === 'efectivo') {
      return {
        method: 'efectivo',
        status: 'approved',
        data: {
          denomination: data.denomination || 'Por confirmar',
        },
      };
    }

    throw new Error('Método de pago no soportado');
  };

  // ── RECEIPT ───────────────────────────────────────
  const printReceipt = (order) => {
    if (!order) return;
    const biz = getBizInfo();
    const s = DB.setting() || {};
    const methodLabel = { pago_movil: 'Pago Móvil', transferencia: 'Transferencia', efectivo: 'Efectivo' };
    const statusLabel = { pending: 'Pendiente verificación', approved: 'Aprobado', rejected: 'Rechazado' };

    const receiptHTML = `
    <html>
    <head>
      <title>Recibo #${order.id}</title>
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Courier New', monospace; font-size: 14px; color: #111; background: #fff; padding: 24px; max-width: 400px; margin: 0 auto; }
        h1 { text-align: center; font-size: 22px; font-weight: 900; margin-bottom: 2px; }
        .center { text-align: center; }
        .sub { color: #666; font-size: 12px; }
        .divider { border-top: 1px dashed #ccc; margin: 12px 0; }
        .row { display: flex; justify-content: space-between; padding: 3px 0; }
        .total { font-size: 18px; font-weight: 900; }
        .footer { text-align: center; font-size: 11px; color: #999; margin-top: 16px; }
        .status { font-weight: 700; padding: 4px 10px; border-radius: 99px; }
        .status.approved { background: #d4edda; color: #155724; }
        .status.pending  { background: #fff3cd; color: #856404; }
      </style>
    </head>
    <body>
      <h1>⚡ QuickBite</h1>
      <p class="center sub">${s.businessName || 'Ciudad Ojeda, Zulia'}</p>
      <p class="center sub">${s.phone || ''}</p>
      <div class="divider"></div>
      <div class="row"><span>Pedido</span><strong>${order.id}</strong></div>
      <div class="row"><span>Fecha</span><span>${new Date(order.createdAt).toLocaleString('es-VE')}</span></div>
      <div class="row"><span>Cliente</span><span>${order.userName}</span></div>
      <div class="row"><span>Tipo</span><span>${order.orderType === 'delivery' ? '🛵 Delivery' : '🏪 Pick-up'}</span></div>
      ${order.deliveryAddress ? `<div class="row"><span>Dirección</span><span>${order.deliveryAddress.address}</span></div>` : ''}
      <div class="divider"></div>
      ${(order.items || []).map(i => `
      <div class="row">
        <span>${i.qty}x ${i.name}</span>
        <span>$${(i.price * i.qty).toFixed(2)}</span>
      </div>`).join('')}
      <div class="divider"></div>
      <div class="row"><span>Subtotal</span><span>$${order.subtotal.toFixed(2)}</span></div>
      ${order.deliveryFee > 0 ? `<div class="row"><span>Delivery</span><span>$${order.deliveryFee.toFixed(2)}</span></div>` : ''}
      ${order.discount > 0 ? `<div class="row"><span>Descuento</span><span>-$${order.discount.toFixed(2)}</span></div>` : ''}
      <div class="divider"></div>
      <div class="row total"><span>TOTAL</span><span>$${order.total.toFixed(2)}</span></div>
      <div class="divider"></div>
      <div class="row"><span>Método de pago</span><span>${methodLabel[order.paymentMethod] || order.paymentMethod}</span></div>
      <div class="row">
        <span>Estado del pago</span>
        <span class="status ${order.paymentStatus}">${statusLabel[order.paymentStatus] || order.paymentStatus}</span>
      </div>
      ${order.paymentData?.reference ? `<div class="row"><span>Referencia</span><span>${order.paymentData.reference}</span></div>` : ''}
      <div class="divider"></div>
      <p class="footer">¡Gracias por tu preferencia! 🙏</p>
      <p class="footer">QuickBite – El sabor que amas, cuando quieras</p>
      <p class="footer" style="margin-top:8px">www.quickbite.ve</p>
    </body>
    </html>`;

    const w = window.open('', '_blank', 'width=480,height=640');
    if (w) {
      w.document.write(receiptHTML);
      w.document.close();
      w.print();
    }
  };

  // ── VERIFY PAYMENT (admin use) ─────────────────
  const verify = (orderId, status) => {
    if (!['approved', 'rejected'].includes(status))
      throw new Error('Estado de pago inválido');
    const order = DB.byId('orders', orderId);
    if (!order) throw new Error('Pedido no encontrado');
    DB.update('orders', orderId, {
      paymentStatus: status,
      paymentVerifiedAt: Date.now(),
      ...(status === 'approved' && order.status === 'pending' ? { status: 'preparing' } : {}),
      ...(status === 'rejected' ? { status: 'cancelled' } : {}),
    });
    return DB.byId('orders', orderId);
  };

  return {
    BANKS,
    getBizInfo,
    bankOptionsHTML,
    getDenominations,
    process,
    printReceipt,
    verify,
  };
})();


// --- AUTO-ATTACH TO WINDOW FOR MODULE SUPPORT ---


// --- AUTO-ATTACH TO WINDOW FOR MODULE SUPPORT ---
if(typeof Payments !== 'undefined') window.Payments = Payments;
if(typeof getBizInfo !== 'undefined') window.getBizInfo = getBizInfo;
if(typeof bankOptionsHTML !== 'undefined') window.bankOptionsHTML = bankOptionsHTML;
if(typeof getDenominations !== 'undefined') window.getDenominations = getDenominations;
if(typeof process !== 'undefined') window.process = process;
if(typeof printReceipt !== 'undefined') window.printReceipt = printReceipt;
if(typeof verify !== 'undefined') window.verify = verify;
