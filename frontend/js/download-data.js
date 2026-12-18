// SGB Connect Download & Help Center Data Configuration
// Edit this file to add new APK releases, screenshots, video tutorials, guides, or FAQs.

window.SGB_DOWNLOAD_DATA = {
    app: {
        name: 'SGB Connect',
        company: 'SGB Agro Industries',
        latestVersion: 'v1.2.0',
        build: 'Build 12',
        releaseDate: 'December 18, 2026',
        platform: 'Android 8.0+ (ARM64)',
        fileSize: '50.0 MB',
        latestApkUrl: '#', // Preserved existing APK download URL
        loginUrl: 'index.html',
        privacyUrl: 'privacy-policys.html',
        termsUrl: 'terms-of-service.html'
    },

    releases: [
        {
            version: 'v1.2.0',
            build: 'Build 12',
            date: 'December 18, 2026',
            size: '50.0 MB',
            latest: true,
            apkUrl: '#',
            features: [
                'WhatsApp Payment Proof: Mark/Unmark images with orange border & green Verified badge.',
                'Free Local OCR: Auto-extracts UPI UTR Number and Amount from payment screenshots.',
                'Lead Conversion Wizard: Vertical Call Status cards, Booked order timeline, and Not Interested Lost flow.',
                'WhatsApp Chat: Per-message dropdown menu, Convert button in header, and instant bottom scroll.',
                'Lead Cards: Added HOT / WARM / COLD score badge alongside Priority.'
            ],
            improvements: [
                'Switched chat list to reverse-scroll for instant opening at latest messages.',
                'Reduced release APK size with arm64 split and 98% icon tree-shaking.'
            ],
            fixes: [
                'Fixed End Call button state so InAppCallScreen closes cleanly.',
                'Fixed dark-mode bottom sheet text visibility and overflow.'
            ]
        },
        {
            version: 'v1.1.0',
            build: 'Build 10',
            date: 'December 12, 2026',
            size: '51.4 MB',
            latest: false,
            apkUrl: '#',
            features: [
                'Added Lead Detail Bottom Sheet & full Lead Details timeline.'
            ],
            improvements: [
                'Improved Acefone Click-to-Call integration and call log syncing.'
            ],
            fixes: [
                'Fixed bottom sheet layout overflow on smaller Android screens.'
            ]
        }
    ],

    screenshots: [
        { category: 'CRM Dashboard', title: 'Telecaller Overview', desc: 'Daily lead counts, follow-ups, and quick pipeline metrics.', img: '' },
        { category: 'Lead Management', title: 'Leads & Priority Badges', desc: 'Assigned leads with HOT / WARM / COLD score and swipe actions.', img: '' },
        { category: 'WhatsApp Chat', title: 'Customer Conversations', desc: '24h session indicator, media previews, and per-message menu.', img: '' },
        { category: 'Click-to-Call', title: 'Acefone Dialer & In-App Call', desc: 'Initiate Click-to-Call directly from leads or chat.', img: '' },
        { category: 'Payment Verification', title: 'Marked Payment Proof', desc: 'Orange-framed proof with Verified badge and OCR UTR extraction.', img: '' },
        { category: 'Order Conversion', title: '4-Step Conversion Wizard', desc: 'Vertical Call Status, customer details, decision, and products.', img: '' },
        { category: 'Follow-up Management', title: 'Callback & Follow-up', desc: 'Schedule callbacks and track follow-up dates.', img: '' },
        { category: 'Customer Details', title: 'Lead Details & Proofs', desc: 'Full customer profile, purchase history, and payment proofs.', img: '' }
    ],

    videos: [
        { title: '1. How to Install SGB Connect', desc: 'Download the APK and allow Unknown Sources on Android.', duration: '1:30', url: '' },
        { title: '2. How to Login', desc: 'Sign in with your authorized CRM email/phone and password.', duration: '1:00', url: '' },
        { title: '3. How to Manage Leads', desc: 'Filter Today, New, Open, Follow-up, and Lost leads.', duration: '2:15', url: '' },
        { title: '4. How to Make Calls', desc: 'Use swipe-to-call or the Call button with Acefone Click-to-Call.', duration: '1:45', url: '' },
        { title: '5. How to Use WhatsApp Chat', desc: 'Reply, forward, send media, and check the 24h window.', duration: '2:30', url: '' },
        { title: '6. How to Verify Payment Proof', desc: 'Mark payment screenshots and review extracted UTR & amount.', duration: '1:50', url: '' },
        { title: '7. How to Convert Leads into Orders', desc: 'Complete the 4-step CRM Order Conversion Wizard.', duration: '3:00', url: '' },
        { title: '8. How to Manage Follow-ups', desc: 'Schedule callbacks and log Not Interested reasons.', duration: '1:40', url: '' }
    ],

    guides: {
        telecaller: {
            title: 'Telecaller Guide',
            steps: [
                { title: 'Login', text: 'Open SGB Connect and sign in with your CRM email or phone number and password.' },
                { title: 'View Assigned Leads', text: 'Open the Leads tab to view Today, New, Open, Follow-up, and Lost leads.' },
                { title: 'Understand Lead Priority', text: 'Check the HOT / WARM / COLD score badge and priority fraction on each lead card.' },
                { title: 'Make Calls & WhatsApp', text: 'Swipe right on a lead card to trigger Click-to-Call, or swipe left to open WhatsApp.' },
                { title: 'Update Outcomes & Follow-ups', text: 'Open the Conversion Wizard, choose Call Status (Received, Not Received, Booked, Not Interested, WhatsApp), and schedule follow-ups or convert.' }
            ]
        },
        sales: {
            title: 'Sales Team Guide',
            steps: [
                { title: 'View Customer Information', text: 'Verify customer name, village, taluk, district, state, and PIN code in Step 2.' },
                { title: 'Select Products & Quantities', text: 'Choose products and quantities in Step 4 (Order Configuration).' },
                { title: 'Apply Discounts & Record Payments', text: 'Enter discount and advance amount; attach or reuse the marked WhatsApp payment proof.' },
                { title: 'Create Orders', text: 'Tap Save & Convert to create the draft order for billing review.' }
            ]
        },
        whatsapp: {
            title: 'WhatsApp Guide',
            steps: [
                { title: 'Open Conversations', text: 'Tap WhatsApp in the bottom bar to view customer chats and 24h window status.' },
                { title: 'Send Messages & Media', text: 'Send text replies, quick replies, or media within the active 24h window.' },
                { title: 'Mark Payment Proofs', text: 'Tap the ⌄ menu on any payment image and select Mark as Payment Proof to extract UTR & Amount.' },
                { title: 'Convert Enquiries', text: 'Tap the Convert cart icon in the chat header to open the Conversion Wizard directly.' }
            ]
        },
        packaging: {
            title: 'Packaging Team Guide',
            steps: [
                { title: 'View New Orders', text: 'Open the Packing module in the web CRM to see billed orders ready for packing.' },
                { title: 'Check Quantities & Address', text: 'Verify product SKUs, quantities, and the customer delivery address.' },
                { title: 'Update Packing Status', text: 'Mark the order as Packed once items are boxed and ready for dispatch.' }
            ]
        },
        shipment: {
            title: 'Shipment Team Guide',
            steps: [
                { title: 'View Packed Orders', text: 'Open the Shipping module to view orders marked as Packed.' },
                { title: 'Enter Courier & Tracking ID', text: 'Select the courier/delivery method and enter the tracking number.' },
                { title: 'Update Shipment Status', text: 'Mark as Shipped and update to Delivered upon confirmation.' }
            ]
        },
        admin: {
            title: 'Admin Guide',
            steps: [
                { title: 'Manage CRM Users & Permissions', text: 'Create users, assign roles/departments, and map Zoho Books & Acefone accounts.' },
                { title: 'Assign Leads & Monitor Activity', text: 'Assign leads to telecallers and track call/conversion activity.' },
                { title: 'Configure Integrations & Reports', text: 'Manage WhatsApp Cloud API, Zoho Books sync, and view sales/billing reports.' }
            ]
        }
    },

    faqs: [
        { cat: 'Installation', q: 'How do I install the APK?', a: 'Download the latest APK from this page, tap the downloaded file, allow "Install from this source" if prompted, and tap Install.' },
        { cat: 'Installation', q: 'Why is Android blocking installation?', a: 'Android blocks unknown APKs by default. Enable "Allow from this source" in the prompt or Settings → Apps → Special app access → Install unknown apps.' },
        { cat: 'Installation', q: 'How do I update the app?', a: 'Download the latest version APK here and install it over the existing app. If switching from a debug build, uninstall the old app first.' },
        { cat: 'Installation', q: 'Why is the app not opening?', a: 'Ensure your device runs Android 8.0+ (ARM64) and you installed the release APK.' },
        { cat: 'Login', q: 'How do I get login credentials?', a: 'Contact your CRM Administrator to create your account and assign your role.' },
        { cat: 'Login', q: 'Why am I unable to log in?', a: 'Verify your email/phone, password, and active internet connection.' },
        { cat: 'Login', q: "Why can't I see my assigned leads?", a: 'Pull down to refresh on the Leads screen or confirm with your Admin that leads are assigned to your user.' },
        { cat: 'Calling', q: 'Why is Click-to-Call not working?', a: 'Ensure your CRM user is mapped to an active Acefone Agent & DID in CRM Telephony settings.' },
        { cat: 'Calling', q: 'Why is the call not connecting?', a: 'Check that the customer number is valid and active, and that your Acefone account has outbound calling enabled.' },
        { cat: 'WhatsApp', q: 'Why are WhatsApp messages not loading?', a: 'Check your internet connection and pull to refresh. Free-form messages require an open 24h customer window.' },
        { cat: 'WhatsApp', q: "Why can't I view customer media?", a: 'Ensure you have a stable connection so media can load from storage.' },
        { cat: 'Orders', q: 'How do I convert a lead into an order?', a: 'Open the Conversion Wizard from a lead card or WhatsApp chat, select Call Status, verify customer details, and select products in Step 4.' },
        { cat: 'Orders', q: 'How do I check order status?', a: 'Open the lead and select "Booked" in the Conversion Wizard or check the Orders / Purchase History tab.' }
    ],

    troubleshooting: [
        { title: 'Login Failed', fix: 'Check your internet connection, verify credentials, and contact your CRM Admin if your account is inactive.' },
        { title: 'Leads Not Loading', fix: 'Pull down to refresh the Leads list and verify your internet connection.' },
        { title: 'Calling Not Working', fix: 'Confirm your Acefone Agent & DID mapping in CRM Telephony settings and test with an active phone number.' },
        { title: 'WhatsApp Not Syncing', fix: 'Pull to refresh the chat. Outside the 24h window, only approved template messages can be sent.' },
        { title: 'Payment OCR Not Extracting Details', fix: 'Ensure the screenshot clearly shows the UPI UTR / Reference # and amount, then tap Mark as Payment Proof.' },
        { title: 'App Installation Failed', fix: 'Ensure at least 150 MB free storage and enable "Install from this source" for your browser.' },
        { title: 'APK Update Failed', fix: 'If signature mismatch occurs, uninstall the previous version first, then install the new APK.' }
    ]
};
