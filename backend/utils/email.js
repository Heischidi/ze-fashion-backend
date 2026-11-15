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
        from: '"Zë Luxury Fashion" <no-reply@zefashion.com>',
        to: email,
        subject: 'Verify Your Email Address — ZË Maison',
        html: `
            <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; background-color: #0E0708; color: #F7EDE2; padding: 32px; border: 1px solid #722F37;">
                <h2 style="color: #F7EDE2; font-weight: normal; letter-spacing: 2px;">Welcome to ZË Maison</h2>
                <p style="color: #F7EDE2; opacity: 0.85; font-family: Arial, sans-serif; line-height: 1.6;">Thank you for registering. Please confirm your email address to activate your private client dossier.</p>
                <p style="margin: 28px 0;">
                    <a href="${verificationLink}" style="background-color: #722F37; color: #F7EDE2; padding: 12px 26px; text-decoration: none; display: inline-block; font-family: Arial, sans-serif; letter-spacing: 1px; font-size: 13px; text-transform: uppercase;">Verify Email</a>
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
                <p style="margin: 0; font-weight: bold; color: #0E0708;">${item.title || item.name || 'Maison Piece'}</p>
                <p style="margin: 5px 0 0; color: #722F37; font-size: 14px;">Qty: ${item.quantity || 1}</p>
            </div>
        </div>
    `).join('');

    const mailOptions = {
        from: '"Zë Luxury Fashion" <no-reply@zefashion.com>',
        to: to,
        subject: `You've received a gift from ${senderName} — ZË Maison`,
        html: `
            <div style="font-family: 'Times New Roman', serif; max-width: 600px; margin: 0 auto; background-color: #F7EDE2; color: #0E0708;">
                <div style="background-color: #0E0708; color: #F7EDE2; padding: 24px; text-align: center; border-bottom: 2px solid #722F37;">
                    <h1 style="margin: 0; letter-spacing: 6px; font-weight: normal;">ZË</h1>
                </div>
                <div style="padding: 40px 24px;">
                    <h2 style="color: #722F37; text-align: center; font-size: 26px; font-weight: normal;">A Gift From the Maison</h2>
                    <p style="font-size: 16px; line-height: 1.6; text-align: center; color: #0E0708;">
                        Hello! <span style="font-weight: bold;">${senderName}</span> has sent you a special piece from Zë Luxury Fashion.
                    </p>
                    
                    ${giftMessage ? `
                    <div style="background-color: #EFE2D3; border-left: 4px solid #722F37; padding: 20px; margin: 30px 0; font-style: italic; color: #0E0708;">
                        "${giftMessage}"
                    </div>
                    ` : ''}

                    <h3 style="border-bottom: 1px solid #722F37; padding-bottom: 10px; margin-top: 36px; color: #0E0708; font-weight: normal;">Gift Details</h3>
                    <div style="margin-top: 16px;">
                        ${itemsHtml}
                    </div>

                    <div style="text-align: center; margin-top: 40px;">
                        <a href="${FRONTEND_URL}/signin.html" style="background-color: #722F37; color: #F7EDE2; padding: 15px 30px; text-decoration: none; display: inline-block; font-family: sans-serif; letter-spacing: 2px; font-size: 12px; text-transform: uppercase;">VIEW YOUR GIFT</a>
                    </div>
                </div>
                <div style="background-color: #0E0708; padding: 20px; text-align: center; font-size: 12px; color: #F7EDE2; opacity: 0.8; font-family: sans-serif;">
                    &copy; 2026 ZË Maison &middot; Abuja, Nigeria.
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
        from: '"Zë Luxury Fashion" <ze.thebrand@gmail.com>',
        to: to,
        subject: `Welcome to the Zë Waitlist, ${firstName}!`,
        attachments,
        html: `
            <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #0E0708; color: #F7EDE2; padding: 28px; border: 1px solid #722F37;">
                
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

                <h3 style="font-size: 20px; font-weight: bold; margin-bottom: 15px; border-bottom: 1px solid #722F37; padding-bottom: 10px; color: #F7EDE2;">Event Details</h3>

                <div style="background-color: #722F37; padding: 20px; color: #F7EDE2;">
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Date:</strong> Dec 15, 2025</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Time:</strong> 12.00 PM</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Location:</strong> The Commune Studio, Abuja</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Guest:</strong> ${firstName} ${lastName}</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Ticket Type:</strong> General Entry</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Ticket ID:</strong> ${ticketId}</p>
                    <p style="margin: 5px 0; font-size: 14px;"><strong>Amount Paid:</strong> ₦0 (Free Entry)</p>
                </div>

                <div style="margin-top: 40px; text-align: center; font-size: 12px; color: #EFE2D3;">
                     &copy; 2026 Zë Luxury Fashion.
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

module.exports = { sendVerificationEmail, sendGiftNotification, sendWaitlistWelcome };
