const Donation = require('../models/Donation');
const CollectionAgent = require('../models/CollectionAgent');
const Gallery = require('../models/Gallery');

const seedInitialData = async () => {
  try {
    // 2. Seed Collection Agents if empty
    const agentCount = await CollectionAgent.countDocuments();
    if (agentCount === 0) {
      await CollectionAgent.create([
        {
          agentCode: 'AGT-001',
          name: 'Subhasish Goswami',
          phone: '9832198765',
          assignedArea: 'Nabadwip Town & Ghats',
          totalCollected: 15500,
          pendingSettlement: 5000,
        },
        {
          agentCode: 'AGT-002',
          name: 'Bimal Krishna Das',
          phone: '9734567890',
          assignedArea: 'Mayapur & Teghori',
          totalCollected: 8200,
          pendingSettlement: 0,
        },
        {
          agentCode: 'AGT-003',
          name: 'Pranab Kumar Roy',
          phone: '9434123456',
          assignedArea: 'Krishnanagar & Shantipur',
          totalCollected: 12000,
          pendingSettlement: 3500,
        },
      ]);
      console.log('🌱 Seeded initial collection agents');
    }

    // 3. Seed Initial Donations if empty
    const donationCount = await Donation.countDocuments();
    if (donationCount === 0) {
      await Donation.create([
        {
          receiptNo: 'CKF-2026-001',
          memberId: 'CKF-M-001',
          donorName: 'Shyamasundar Das',
          mobile: '9832104512',
          email: 'shyamasundar@example.com',
          address: 'Harisabha Para, Nabadwip',
          amount: 5001,
          amountInWords: 'Five Thousand One Rupees Only',
          channel: 'Walk-in to Foundation',
          paymentMode: 'Cash',
          purpose: 'Daily Anna Daan Seva',
          collectedBy: 'Krishnendu Chakraborty',
          settlementStatus: 'Settled',
          status: 'Completed',
        },
        {
          receiptNo: 'CKF-2026-002',
          memberId: 'CKF-M-002',
          donorName: 'Anandamayee Devi',
          mobile: '9679014230',
          email: 'anandamayee@example.com',
          address: 'Bowbazar Road, Nabadwip',
          amount: 2500,
          amountInWords: 'Two Thousand Five Hundred Rupees Only',
          channel: 'Field Collection',
          paymentMode: 'Cash',
          purpose: 'Temple Renovation & Maintenance',
          collectedBy: 'Subhasish Goswami (AGT-001)',
          agentId: 'AGT-001',
          agentName: 'Subhasish Goswami',
          settlementStatus: 'Pending Office Deposit',
          status: 'Completed',
        },
        {
          receiptNo: 'CKF-2026-003',
          memberId: 'CKF-M-003',
          donorName: 'Gouranga Charan Chakraborty',
          mobile: '9123456780',
          email: 'gouranga@example.com',
          address: 'College Para, Nabadwip',
          amount: 10000,
          amountInWords: 'Ten Thousand Rupees Only',
          channel: 'Online Donation',
          paymentMode: 'UPI',
          purpose: 'Festivals & Utsavs Seva',
          collectedBy: 'Central Office Portal',
          settlementStatus: 'Settled',
          status: 'Completed',
        },
      ]);
      console.log('🌱 Seeded initial donations');
    }

    // 4. Seed Gallery if empty
    const galleryCount = await Gallery.countDocuments();
    if (galleryCount === 0) {
      await Gallery.create([
        {
          title: 'Sri Sri Radha Madan Mohan & Gaura-Nitai Altar',
          category: 'Temple & Altar',
          image: '/assets/Opulent Gaura-Nitai and Madan Mohan Altar.png',
          caption: 'Divine sanctum adorned with floral shringar during Mangala Aarti at Nabadwip Dham.',
        },
        {
          title: 'Sacred Harinam Sankirtan at Sacred Ghats',
          category: 'River Ghats & Dham',
          image: '/assets/Golden Kirtan by the Sacred Ghats.png',
          caption: 'Devotees chanting Harinam on the banks of sacred Bhagirathi Ganga.',
        },
        {
          title: 'Nabadwip Dham Mandir in Golden Sunlight',
          category: 'Temple & Altar',
          image: '/assets/Nabadwip Dham Temple in Sunshine.png',
          caption: 'Exterior heritage sanctum of Sri Sri Chintamoni Kunja established in 1809.',
        },
        {
          title: 'Devotional Procession Before Lord Jagannath',
          category: 'Festivals & Utsavs',
          image: '/assets/Devotional Procession Before Lord Jagannath.png',
          caption: 'Annual Rath Yatra procession through Bowbazar Road, Nabadwip.',
        },
      ]);
      console.log('🌱 Seeded initial gallery items');
    }
  } catch (error) {
    console.error('Error seeding data:', error.message);
  }
};

module.exports = seedInitialData;

