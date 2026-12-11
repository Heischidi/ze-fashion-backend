const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://ze-fashion-backend.vercel.app').replace(/\/$/, '');

// Configure transporter
const smtpPort = parseInt(process.env.SMTP_PORT || '587');
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    },
    debug: true,
    logger: true
});

async function sendVerificationEmail(email, verificationLink) {
    const mailOptions = {
        from: '"Zë Fashion" <no-reply@zefashion.com>',
        to: email,
        subject: 'Verify Your Email Address — Zë',
        html: `
            <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; background-color: #0E0708; color: #F7EDE2; padding: 32px; border: 1px solid #360000;">
                <h2 style="color: #F7EDE2; font-weight: normal; letter-spacing: 2px;">Welcome to Zë</h2>
                <p style="color: #F7EDE2; opacity: 0.85; font-family: Arial, sans-serif; line-height: 1.6;">Thank you for registering. Please confirm your email address to activate your Zë account.</p>
                <p style="margin: 28px 0;">
                    <a href="${verificationLink}" style="background-color: #360000; color: #F7EDE2; padding: 12px 26px; text-decoration: none; display: inline-block; font-family: Arial, sans-serif; letter-spacing: 1px; font-size: 13px; text-transform: uppercase;">Verify Email</a>
                </p>
                <p style="font-size: 12px; color: #F7EDE2; opacity: 0.6; font-family: Arial, sans-serif;">If you did not create an account, you may safely disregard this message.</p>
                <p style="font-size: 12px; color: #F7EDE2; opacity: 0.5; word-break: break-all; font-family: Arial, sans-serif;">Link: ${verificationLink}</p>
            </div>
        `
    };

    try {
        const info = await transporter.sendMail(mailOptions);
        console.log('Verification email sent: %s', info.messageId);
        // Preview only available when sending through an Ethereal account
        if (nodemailer.getTestMessageUrl(info)) {
            console.log('Preview URL: %s', nodemailer.getTestMessageUrl(info));
        }
        return true;
    } catch (error) {
        console.error('Error sending email:', error);
        return false;
    }
}

async function sendGiftNotification(to, giftMessage, senderName, items) {
    const safeItems = Array.isArray(items) ? items : [];
    const fallbackThumb = `${FRONTEND_URL}/images/greenoxgirlstandingplaceholder.jpeg`;
    const itemsHtml = safeItems.map(item => `
        <div style="border-bottom: 1px solid #E4D3C1; padding: 12px 0; display: flex; align-items: center;">
            <img src="${item.image || item.image_url || fallbackThumb}" style="width: 60px; height: 72px; object-fit: cover; margin-right: 15px;">
            <div>
                <p style="margin: 0; font-weight: bold; color: #0E0708;">${item.title || item.name || 'Zë Art Piece'}</p>
                <p style="margin: 5px 0 0; color: #360000; font-size: 14px;">Qty: ${item.quantity || 1}</p>
            </div>
        </div>
    `).join('');

    const mailOptions = {
        from: '"Zë Fashion" <no-reply@zefashion.com>',
        to: to,
        subject: `You received a Zë gift from @${senderName}`,
        html: `
            <div style="font-family: 'Times New Roman', serif; max-width: 600px; margin: 0 auto; background-color: #F7EDE2; color: #0E0708;">
                <div style="background-color: #0E0708; color: #F7EDE2; padding: 24px; text-align: center; border-bottom: 2px solid #360000;">
                    <h1 style="margin: 0; letter-spacing: 6px; font-weight: normal;">ZË</h1>
                </div>
                <div style="padding: 40px 24px;">
                    <h2 style="color: #360000; text-align: center; font-size: 26px; font-weight: normal;">You Received a Gift</h2>
                    <p style="font-size: 16px; line-height: 1.6; text-align: center; color: #0E0708;">
                        Hello! You have received a Zë Art Piece gift from <span style="font-weight: bold;">@${senderName}</span>.
                    </p>
                    
                    ${giftMessage ? `
                    <div style="background-color: #EFE2D3; border-left: 4px solid #360000; padding: 20px; margin: 30px 0; font-style: italic; color: #0E0708;">
                        "${giftMessage}"
                    </div>
                    ` : ''}

                    <h3 style="border-bottom: 1px solid #360000; padding-bottom: 10px; margin-top: 36px; color: #0E0708; font-weight: normal;">Gift Details</h3>
                    <div style="margin-top: 16px;">
                        ${itemsHtml}
                    </div>

                    <div style="text-align: center; margin-top: 40px;">
                        <a href="${FRONTEND_URL}/signin.html" style="background-color: #360000; color: #F7EDE2; padding: 15px 30px; text-decoration: none; display: inline-block; font-family: sans-serif; letter-spacing: 2px; font-size: 12px; text-transform: uppercase;">VIEW YOUR GIFT</a>
                    </div>
                </div>
                <div style="background-color: #0E0708; padding: 20px; text-align: center; font-size: 12px; color: #F7EDE2; opacity: 0.8; font-family: sans-serif;">
                    &copy; 2026 Zë &middot; Abuja, Nigeria.
                </div>
            </div>
        `
    };

    try {
        const info = await transporter.sendMail(mailOptions);
        console.log('Gift email sent: %s', info.messageId);
        if (nodemailer.getTestMessageUrl(info)) {
            console.log('Preview URL: %s', nodemailer.getTestMessageUrl(info));
        }
        return true;
    } catch (error) {
        console.error('Error sending gift email:', error);
        return false;
    }
}

async function sendWaitlistWelcome(to, firstName, lastName, ticketId) {
    const flyerPath = path.join(__dirname, '..', 'images', 'EventTopper.jpg');
    const attachments = fs.existsSync(flyerPath)
        ? [{
            filename: 'EventTopper.jpg',
            path: flyerPath,
            cid: 'eventFlyer'
        }]
        : [];

    const mailOptions = {
        from: '"Zë Fashion" <ze.thebrand@gmail.com>',
        to: to,
        subject: `Welcome to the Zë Waitlist, ${firstName}!`,
        attachments,
        html: `
            <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #0E0708; color: #F7EDE2; padding: 28px; border: 1px solid #360000;">
                
                ${attachments.length ? `
                <div style="text-align: center; margin-bottom: 30px;">
                   <img src="cid:eventFlyer" alt="ZE Event Flyer" style="width: 100%; height: auto;">
                </div>` : ''}

                <p style="font-size: 16px; margin-bottom: 20px;">Hello <strong>${firstName}</strong>,</p>

                <p style="font-size: 16px; margin-bottom: 20px; line-height: 1.5; color: #F7EDE2;">
                    Welcome to something different. Your registration for the <strong>ZË Fashion × Creativity Exhibition — STILL</strong> is officially confirmed and we're thrilled to have you.
                </p>

                <p style="font-size: 16px; margin-bottom: 30px; line-height: 1.5; color: #EFE2D3;">
                    This isn't just another event. It's an immersive experience — a moment where creativity, fashion, art, and atmosphere come alive in a way Abuja has never seen before.
                </p>

                <h3 style="font-size: 20px; font-weight: bold; margin-bottom: 15px; border-bottom: 1px solid #360000; padding-bottom: 10px; color: #F7EDE2;">Event Details</h3>

                <div style="background-color: #360000; padding: 20px; color: #F7EDE2;">
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Date:</strong> Dec 15, 2025</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Time:</strong> 12.00 PM</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Location:</strong> The Commune Studio, Abuja</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Guest:</strong> ${firstName} ${lastName}</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Ticket Type:</strong> General Entry</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Ticket ID:</strong> ${ticketId}</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Amount Paid:</strong> ₦0 (Free Entry)</p>
                </div>

                <div style="margin-top: 40px; text-align: center; font-size: 12px; color: #EFE2D3;">
                     &copy; 2026 Zë Fashion.
                </div>
            </div>
        `
    };

    try {
        const info = await transporter.sendMail(mailOptions);
        console.log('Waitlist email sent: %s', info.messageId);
        return true;
    } catch (error) {
        console.error('Error sending waitlist email:', error);
        return false;
    }
}

async function sendZeTemplateEmail(to, subject, heading, bodyHtml) {
    const mailOptions = {
        from: '"Zë Fashion" <no-reply@zefashion.com>',
        to,
        subject,
        html: `
            <div style="font-family: 'Times New Roman', serif; max-width: 600px; margin: 0 auto; background-color: #F7EDE2; color: #0E0708;">
                <div style="background-color: #0E0708; color: #F7EDE2; padding: 24px; text-align: center; border-bottom: 2px solid #360000;">
                    <h1 style="margin: 0; letter-spacing: 6px; font-weight: normal;">ZË</h1>
                </div>
                <div style="padding: 36px 26px;">
                    <h2 style="color: #360000; font-size: 24px; font-weight: normal; margin-top: 0;">${heading}</h2>
                    <div style="font-family: 'Helvetica Neue', Arial, sans-serif; font-size: 14px; line-height: 1.65; color: #0E0708;">
                        ${bodyHtml}
                    </div>
                </div>
                <div style="background-color: #0E0708; padding: 18px; text-align: center; font-size: 12px; color: #F7EDE2; font-family: sans-serif;">
                    &copy; 2026 Zë &middot; Abuja, Nigeria
                </div>
            </div>
        `
    };
    try {
        await transporter.sendMail(mailOptions);
        return true;
    } catch (error) {
        console.error('Error sending email:', subject, error.message);
        return false;
    }
}

async function sendConsultationConfirmationEmail(to, booking) {
    const feeLabel = Number(booking.fee_amount || 0) > 0
        ? `₦${Number(booking.fee_amount).toLocaleString()} (Paid)`
        : 'Complimentary (Launch Promotion)';
    return sendZeTemplateEmail(
        to,
        'Your Zë Styling Consultation Request',
        'Styling Consultation Confirmed',
        `
            <p>Hello <strong>${booking.customer_name || 'there'}</strong>,</p>
            <p>Your personal styling consultation with Zë has been recorded.</p>
            <div style="background:#EFE2D3; border-left:4px solid #360000; padding:16px; margin:20px 0;">
                <p style="margin:4px 0;"><strong>Preferred Date / Time:</strong> ${booking.preferred_date || 'To be confirmed'}</p>
                <p style="margin:4px 0;"><strong>Fee:</strong> ${feeLabel}</p>
                <p style="margin:4px 0;"><strong>Booking ID:</strong> #CON-${booking.id}</p>
            </div>
            <p>After your session, your tailored Curated Selection and colour palette notes will appear directly inside your <a href="${FRONTEND_URL}/account.html#curated" style="color:#360000;">Zë Account</a>.</p>
        `
    );
}

async function sendCuratedSelectionEmail(to, customerName, selectionTitle) {
    return sendZeTemplateEmail(
        to,
        `Your Zë Curated Selection is Ready — ${selectionTitle}`,
        'Your Curated Selection is Ready',
        `
            <p>Hello <strong>${customerName || 'there'}</strong>,</p>
            <p>Your Zë stylist has prepared a personal Curated Selection for you: <strong>${selectionTitle}</strong>.</p>
            <p style="margin-top:24px;">
                <a href="${FRONTEND_URL}/account.html#curated" style="background-color:#360000; color:#F7EDE2; padding:14px 26px; text-decoration:none; display:inline-block; font-size:12px; letter-spacing:2px; text-transform:uppercase;">Open Curated Selection</a>
            </p>
        `
    );
}

async function sendSpaEntitlementEmail(to, customerName, entitlement) {
    const expiry = entitlement.expires_at ? new Date(entitlement.expires_at).toDateString() : 'within 7 days of purchase';
    return sendZeTemplateEmail(
        to,
        `Your Complimentary Zë Spa Session (${entitlement.code})`,
        'Complimentary Spa Session Privilege',
        `
            <p>Hello <strong>${customerName || 'there'}</strong>,</p>
            <p>Thank you for your Zë order (#${entitlement.order_id}). Your order includes one complimentary spa session in <strong>${entitlement.location || 'Gwarinpa, Abuja'}</strong>.</p>
            <div style="background:#EFE2D3; border-left:4px solid #360000; padding:16px; margin:20px 0;">
                <p style="margin:4px 0;"><strong>Redemption Code:</strong> ${entitlement.code}</p>
                <p style="margin:4px 0;"><strong>Location:</strong> ${entitlement.location || 'Gwarinpa, Abuja'}</p>
                <p style="margin:4px 0;"><strong>Text to Book:</strong> ${entitlement.contact_phone || '+234 701 748 3293'}</p>
                <p style="margin:4px 0;"><strong>Valid Until:</strong> ${expiry}</p>
            </div>
            <p>Please send a text message with your redemption code and preferred appointment date to schedule (subject to availability, one session per qualifying order).</p>
        `
    );
}

async function sendOrderStatusEmail(to, order, statusLabel, riderInfo = null) {
    if (!to) return false;
    const trkLink = order.tracking_token
        ? `${FRONTEND_URL}/track-order.html?token=${encodeURIComponent(order.tracking_token)}`
        : `${FRONTEND_URL}/track-order.html`;
    return sendZeTemplateEmail(
        to,
        `Zë Order #${order.id} Update — ${statusLabel}`,
        `Order Update: ${statusLabel}`,
        `
            <p>Hello,</p>
            <p>Your Zë order <strong>#${order.id}</strong> status is now: <strong>${statusLabel}</strong>.</p>
            ${riderInfo && riderInfo.rider_name ? `
            <div style="background:#EFE2D3; border-left:4px solid #360000; padding:14px; margin:18px 0;">
                <p style="margin:3px 0;"><strong>Assigned Delivery Rider:</strong> ${riderInfo.rider_name}</p>
                <p style="margin:3px 0;"><strong>Rider Phone:</strong> ${riderInfo.rider_phone || 'Provided by dispatch'}</p>
                ${riderInfo.tracking_reference ? `<p style="margin:3px 0;"><strong>Dispatch Ref:</strong> ${riderInfo.tracking_reference}</p>` : ''}
            </div>
            ` : ''}
            <p style="margin-top:22px;">
                <a href="${trkLink}" style="background-color:#360000; color:#F7EDE2; padding:12px 24px; text-decoration:none; display:inline-block; font-size:12px; letter-spacing:2px; text-transform:uppercase;">Track Your Order</a>
            </p>
        `
    );
}

async function sendComplaintResolutionEmail(to, complaint, orderId, trackingToken = '') {
    if (!to) return false;
    const trkLink = trackingToken
        ? `${FRONTEND_URL}/track-order.html?token=${encodeURIComponent(trackingToken)}`
        : `${FRONTEND_URL}/track-order.html`;
    const isRefundApproved = complaint.resolution_type === 'refund' && complaint.status === 'approved';
    return sendZeTemplateEmail(
        to,
        `Update on Your Zë Order #${orderId} Report`,
        'Order Report Update',
        `
            <p>Hello,</p>
            <p>We have reviewed your report for order <strong>#${orderId}</strong>.</p>
            <div style="background:#EFE2D3; border-left:4px solid #360000; padding:14px; margin:18px 0;">
                <p style="margin:3px 0;"><strong>Status:</strong> ${String(complaint.status || '').toUpperCase()}</p>
                ${complaint.resolution_type ? `<p style="margin:3px 0;"><strong>Decision:</strong> ${complaint.resolution_type}</p>` : ''}
                ${complaint.refund_amount ? `<p style="margin:3px 0;"><strong>Approved Refund Amount:</strong> ₦${Number(complaint.refund_amount).toLocaleString()}</p>` : ''}
                ${complaint.resolution_notes ? `<p style="margin:6px 0 0;">${complaint.resolution_notes}</p>` : ''}
            </div>
            ${isRefundApproved ? `<p>Please open your order tracking page to choose between instant <strong>Zë Credit</strong> or a refund to your <strong>original payment method</strong> (3–5 business days after approval).</p>` : ''}
            <p style="margin-top:22px;">
                <a href="${trkLink}" style="background-color:#360000; color:#F7EDE2; padding:12px 24px; text-decoration:none; display:inline-block; font-size:12px; letter-spacing:2px; text-transform:uppercase;">View Order &amp; Respond</a>
            </p>
        `
    );
}

module.exports = {
    sendVerificationEmail,
    sendGiftNotification,
    sendWaitlistWelcome,
    sendConsultationConfirmationEmail,
    sendCuratedSelectionEmail,
    sendSpaEntitlementEmail,
    sendOrderStatusEmail,
    sendComplaintResolutionEmail
};
